//! One native session, one pending turn and one set of polling clocks for both windows.
use crate::{
    api::{Api, Error, User},
    windows,
};
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{
    sync::{mpsc, Mutex as AsyncMutex, Notify},
    time::sleep,
};

#[derive(Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Message {
    text: String,
    from_agent: bool,
    timestamp: String,
}

struct Conversation {
    agent_name: Option<String>,
    messages: Vec<Message>,
}

fn name(value: &Value) -> Option<&str> {
    value.as_str().map(str::trim).filter(|s| !s.is_empty())
}

#[derive(Deserialize)]
struct StoredMessage {
    message: String,
    original_message: Option<String>,
    from_agent: bool,
    timestamp: String,
}

impl From<StoredMessage> for Message {
    fn from(line: StoredMessage) -> Self {
        // For inbound messages "message" may be the agent's interpretation.
        // Only the original is the user's verbatim text.
        let text = line
            .original_message
            .filter(|s| !line.from_agent && !s.trim().is_empty())
            .unwrap_or(line.message);
        Self {
            text,
            from_agent: line.from_agent,
            timestamp: line.timestamp,
        }
    }
}

#[derive(Clone, Serialize)]
struct Pending {
    text: String,
    status: &'static str,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    revision: u64,
    status: &'static str,
    user: Option<User>,
    agent_name: Option<String>,
    agent: Value,
    room: Value,
    thought: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    messages: Option<Vec<Message>>,
    pending: Option<Pending>,
    error: Option<String>,
    reply_seq: u64,
    // Epoch fences old requests during account changes. Turn guards a
    // history read started before a send from replacing its newer result.
    #[serde(skip)]
    epoch: u64,
    #[serde(skip)]
    turn: u64,
    #[serde(skip)]
    loaded: bool,
}

impl Snapshot {
    fn empty(epoch: u64, revision: u64, status: &'static str) -> Self {
        Self {
            epoch,
            revision,
            status,
            user: None,
            agent_name: None,
            agent: Value::Null,
            room: Value::Null,
            thought: Value::Null,
            messages: Some(vec![]),
            pending: None,
            error: None,
            reply_seq: 0,
            turn: 0,
            loaded: false,
        }
    }

    fn begin(&mut self, text: String) -> Result<(), String> {
        if self.user.is_none() || self.status != "online" || !self.loaded {
            return Err("Wait for the conversation to connect.".into());
        }
        if self.pending.is_some() {
            return Err("A message is already in progress.".into());
        }
        self.turn += 1;
        self.pending = Some(Pending {
            text,
            status: "Sending",
        });
        self.error = None;
        Ok(())
    }

    fn disconnect(&mut self) {
        self.status = "offline";
        self.room = Value::Null;
        // Keep the last good transcript for comparison when a delayed reply arrives.
    }

    fn room_changed(&self, room: &Value) -> bool {
        name(&room["agent_name"]).is_some_and(|next| self.agent_name.as_deref() != Some(next))
    }

    // History owns the speaker name. The profile and room can refresh at
    // different times or be unavailable when a conversation changes.
    fn select_agent(&mut self, speaker: Option<String>, profile: Option<Value>) {
        let next = speaker
            .or_else(|| name(&profile.as_ref()?["name"]).map(str::to_owned))
            .or_else(|| name(&self.room["agent_name"]).map(str::to_owned))
            .or_else(|| self.agent_name.clone());
        let profile = profile.filter(|p| name(&p["name"]) == next.as_deref());
        let changed_id = profile.as_ref().is_some_and(|p| {
            self.agent["id"].is_string() && p["id"].is_string() && p["id"] != self.agent["id"]
        });
        if next != self.agent_name || changed_id {
            self.loaded = false;
            self.agent = Value::Null;
            self.thought = Value::Null;
            self.error = None;
        }
        self.agent_name = next;
        if let Some(profile) = profile {
            self.agent = profile;
        }
        if self.room_changed(&self.room) {
            self.room = Value::Null;
        }
    }

    fn reconcile(&mut self, messages: Vec<Message>) {
        if self.loaded
            && messages.last().is_some_and(|m| m.from_agent)
            && self.messages.as_ref().and_then(|m| m.last()) != messages.last()
        {
            self.reply_seq += 1;
        }
        self.messages = Some(messages);
        self.loaded = true;
    }

    fn reconcile_reply(&mut self, lines: Vec<Message>, result: &Value) {
        let previous = self.reply_seq;
        self.reconcile(lines);
        if self.reply_seq == previous || !self.agent.is_object() {
            return;
        }
        // A job can be ignored, or a newer reply may already be in the transcript.
        // Only pair the returned pose with the new message it actually describes.
        let Some(reply) = result["response"].as_str().filter(|t| !t.trim().is_empty()) else {
            return;
        };
        if let Some(pose) = result["expression"]
            .as_str()
            .filter(|t| !t.trim().is_empty())
        {
            if self
                .messages
                .as_ref()
                .and_then(|lines| lines.last())
                .is_some_and(|m| m.text.trim() == reply.trim())
            {
                self.agent["global_expression"] = Value::from(pose);
            }
        }
    }
}

pub struct Backend {
    api: Api,
    data: Mutex<Snapshot>,
    auth: AsyncMutex<()>,
    notify: Notify,
    updates: mpsc::UnboundedSender<(AppHandle, Snapshot)>,
}
impl Backend {
    pub fn new(dir: PathBuf) -> Result<Self, String> {
        // Event emission can wait on WebView2's UI thread. Never hold the state
        // mutex in that call. A single ordered consumer keeps deltas in sequence.
        let (updates, mut changes) = mpsc::unbounded_channel::<(AppHandle, Snapshot)>();
        tauri::async_runtime::spawn(async move {
            let mut displayed = None;
            while let Some((app, change)) = changes.recv().await {
                if change.epoch == app.state::<Backend>().epoch() {
                    if displayed != change.agent_name {
                        if let Some(window) = app.get_webview_window("companion") {
                            let title = match &change.agent_name {
                                Some(agent) => format!("Kasama · {agent}"),
                                None => "Kasama Companion".to_owned(),
                            };
                            let _ = window.set_title(&title);
                        }
                        displayed.clone_from(&change.agent_name);
                    }
                    let _ = app.emit("soul-state", &change);
                }
            }
        });
        Ok(Self {
            updates,
            api: Api::new(dir)?,
            data: Mutex::new(Snapshot::empty(0, 0, "starting")),
            auth: AsyncMutex::new(()),
            notify: Notify::new(),
        })
    }
    pub fn signed_in(&self) -> bool {
        self.data.lock().unwrap().user.is_some()
    }

    fn epoch(&self) -> u64 {
        self.data.lock().unwrap().epoch
    }

    fn edit(&self, app: &AppHandle, epoch: u64, full: bool, change: impl FnOnce(&mut Snapshot)) {
        let mut data = self.data.lock().unwrap();
        if epoch == data.epoch {
            change(&mut data);
            publish(app, &mut data, full);
        }
    }

    fn failure(&self, app: &AppHandle, epoch: u64, error: Error) -> String {
        if error == Error::Expired {
            self.edit(app, epoch, true, |s| {
                *s = Snapshot::empty(epoch + 1, s.revision, "expired")
            });
            windows::sync_companion(app);
        } else if error == Error::Offline {
            self.edit(app, epoch, false, Snapshot::disconnect);
        }
        error.message()
    }
}

// A two-second room refresh needn't copy a thousand chat lines.
fn publish(app: &AppHandle, data: &mut Snapshot, full: bool) {
    data.revision += 1;
    let history = if full { None } else { data.messages.take() };
    let _ = app
        .state::<Backend>()
        .updates
        .send((app.clone(), data.clone()));
    if history.is_some() {
        data.messages = history;
    }
}

#[tauri::command]
pub fn snapshot(state: State<'_, Backend>) -> Snapshot {
    state.data.lock().unwrap().clone()
}

pub fn wake(app: &AppHandle) {
    app.state::<Backend>().notify.notify_one();
}

fn require_id(id: &str) -> Result<&str, String> {
    if id.is_empty()
        || id.len() > 100
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    {
        return Err("Invalid identifier.".into());
    }
    Ok(id)
}

async fn identify(app: &AppHandle, action: &str, fields: Value) -> Result<(), String> {
    let state = app.state::<Backend>();
    let guard = state.auth.try_lock().map_err(|_| "Already signing in.")?;
    let epoch = {
        let mut s = state.data.lock().unwrap();
        match action {
            "retry" if s.user.is_some() => {
                state.notify.notify_one();
                return Ok(());
            }
            "login" | "guest" if s.user.is_some() => {
                return Err("Sign out before switching accounts.".into())
            }
            "claim" if !s.user.as_ref().is_some_and(|u| u.guest) || s.pending.is_some() => {
                return Err("Wait until your guest conversation is ready.".into())
            }
            "login" | "guest" | "claim" | "retry" | "logout" => (),
            _ => return Err("Unknown account action.".into()),
        }
        s.epoch += 1;
        s.error = None;
        s.epoch
    };
    let result = state.api.establish(epoch, action, fields).await;
    let status = match result {
        Ok(Some(user)) => {
            state.edit(app, epoch, true, |s| {
                s.user = Some(user);
                s.status = if s.loaded { "online" } else { "starting" };
            });
            Ok(())
        }
        Ok(None) => {
            state.edit(app, epoch, true, |s| {
                *s = Snapshot::empty(epoch, s.revision, "signedOut")
            });
            Ok(())
        }
        Err(err) => {
            let message = if err == Error::Http(409) {
                "That email is already registered.".to_owned()
            } else {
                err.message()
            };
            state.edit(app, epoch, true, |s| {
                if err == Error::Expired || action == "logout" {
                    *s = Snapshot::empty(epoch, s.revision, "expired");
                } else if err == Error::Offline {
                    s.disconnect();
                } else {
                    s.status = if s.user.is_some() {
                        "online"
                    } else {
                        "signedOut"
                    };
                }
                if s.user.is_none() {
                    s.error = Some(message.clone());
                }
            });
            Err(message)
        }
    };
    drop(guard);
    windows::sync_companion(app);
    if state.signed_in() {
        state.notify.notify_one();
    }
    status
}

#[tauri::command]
pub async fn authenticate(
    app: AppHandle,
    action: String,
    email: Option<String>,
    password: Option<String>,
    username: Option<String>,
) -> Result<(), String> {
    let mut fields = json!({"email":email,"password":password});
    if action == "claim" {
        fields["username"] = json!(username);
    }
    identify(&app, &action, fields).await
}

#[tauri::command]
pub async fn room_control(app: AppHandle, action: String) -> Result<(), String> {
    if !matches!(action.as_str(), "pause" | "resume") {
        return Err("Invalid activity control.".into());
    }
    let state = app.state::<Backend>();
    let epoch = state.epoch();
    state
        .api
        .request(
            epoch,
            Method::POST,
            "room/control",
            Some(json!({"action":action})),
        )
        .await
        .map_err(|err| state.failure(&app, epoch, err))?;
    state.notify.notify_one();
    Ok(())
}

#[tauri::command]
pub async fn library(
    app: AppHandle,
    action: String,
    id: Option<String>,
    offset: Option<u32>,
    writing: Option<Value>,
) -> Result<Value, String> {
    let state = app.state::<Backend>();
    let epoch = state.epoch();
    let id = || require_id(id.as_deref().unwrap_or_default());
    let (method, path, body) = match action.as_str() {
        "list" => (Method::GET, "library".to_string(), None),
        "get" => (Method::GET, format!("library/{}", id()?), None),
        "reflections" => (
            Method::GET,
            format!(
                "library/{}/reflections?offset={}",
                id()?,
                offset.unwrap_or(0)
            ),
            None,
        ),
        "add" => (Method::POST, "library".to_string(), writing),
        "archive" | "restore" => (
            Method::PATCH,
            format!("library/{}", id()?),
            Some(json!({"archived":action=="archive"})),
        ),
        _ => return Err("Unknown library action.".into()),
    };
    let changed = method != Method::GET;
    let data = state
        .api
        .request(epoch, method, &path, body)
        .await
        .map_err(|err| state.failure(&app, epoch, err))?;
    if changed {
        state.notify.notify_one();
    }
    Ok(data.body)
}

async fn history(api: &Api, epoch: u64) -> crate::api::Result<Conversation> {
    let mut result = api.get(epoch, "messages/conversation").await?;
    let conversation = &mut result["conversation"];
    let lines: Vec<StoredMessage> =
        serde_json::from_value(conversation["messages"].take()).map_err(|_| Error::Invalid)?;
    Ok(Conversation {
        agent_name: name(&conversation["agent_name"]).map(str::to_owned),
        messages: lines.into_iter().map(Message::from).collect(),
    })
}

#[tauri::command]
pub fn send_message(app: AppHandle, message: String) -> Result<(), String> {
    let message = message.trim().to_string();
    if message.is_empty() || message.chars().count() > 4000 {
        return Err("Send 1–4,000 characters.".into());
    }
    let epoch = {
        let state = app.state::<Backend>();
        let _guard = state
            .auth
            .try_lock()
            .map_err(|_| "Please wait for sign-in to finish.")?;
        let mut s = state.data.lock().unwrap();
        s.begin(message.clone())?;
        publish(&app, &mut s, false);
        s.epoch
    };
    tauri::async_runtime::spawn(async move {
        track_turn(app, epoch, message).await;
    });
    Ok(())
}

fn progress(app: &AppHandle, state: &Backend, epoch: u64, status: &'static str) {
    state.edit(app, epoch, false, |s| {
        if let Some(p) = s.pending.as_mut() {
            p.status = status;
        }
    });
}

async fn track_turn(app: AppHandle, epoch: u64, message: String) {
    let state = app.state::<Backend>();
    let submission = state
        .api
        .request(
            epoch,
            Method::POST,
            "messages/submit",
            Some(json!({"message":message,"type":"dm"})),
        )
        .await;
    const UNKNOWN: &str = "Delivery is uncertain. Check the conversation before sending again.";
    let mut issue = None;
    let mut result = Value::Null;
    match submission {
        Ok(ticket) => {
            if let Some(job) = ticket.body["job_id"]
                .as_str()
                .and_then(|id| require_id(id).ok())
            {
                progress(&app, &state, epoch, "Queued");
                let path = format!("jobs/{job}");
                let mut delay = ticket.wait;
                let deadline = Instant::now() + Duration::from_secs(15 * 60);
                loop {
                    sleep(Duration::from_secs(delay)).await;
                    if epoch != state.epoch() {
                        return;
                    }
                    if Instant::now() > deadline {
                        issue = Some(UNKNOWN.into());
                        break;
                    }
                    match state.api.request(epoch, Method::GET, &path, None).await {
                        Ok(r) => {
                            delay = r.wait;
                            match r.body["status"].as_str() {
                                Some("queued" | "deferred") => {
                                    progress(&app, &state, epoch, "Queued")
                                }
                                Some("running" | "started") => {
                                    progress(&app, &state, epoch, "Replying")
                                }
                                Some("succeeded" | "finished") => {
                                    result = r.body["result"].clone();
                                    break;
                                }
                                _ => {
                                    issue = Some("The reply could not be completed.".into());
                                    break;
                                }
                            }
                        }
                        Err(err @ (Error::Offline | Error::Http(429 | 500..=599))) => {
                            state.failure(&app, epoch, err);
                            progress(&app, &state, epoch, "Reconnecting");
                            delay = 10;
                        }
                        Err(e) => {
                            state.failure(&app, epoch, e);
                            issue = Some(UNKNOWN.into());
                            break;
                        }
                    }
                }
            } else if ticket.body.get("response").is_some() {
                result = ticket.body;
            } else {
                issue = Some(UNKNOWN.into());
            }
        }
        Err(err) => {
            let msg = state.failure(&app, epoch, err);
            issue = Some(if matches!(err, Error::Http(400..=499)) {
                msg
            } else {
                UNKNOWN.into()
            });
        }
    }
    if epoch != state.epoch() {
        return;
    }
    progress(&app, &state, epoch, "Syncing");
    // The conversation is canonical. Never append the job's response to it:
    // the worker has already committed both messages before marking success.
    let lines = history(&state.api, epoch).await;
    if let Err(err) = &lines {
        state.failure(&app, epoch, *err);
    }
    state.edit(&app, epoch, true, |s| {
        if let Ok(chat) = lines {
            s.select_agent(chat.agent_name, None);
            s.reconcile_reply(chat.messages, &result);
        } else {
            s.disconnect();
        }
        s.pending = None;
        s.error = issue;
    });
    state.notify.notify_one();
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let _ = identify(&app, "retry", Value::Null).await;
        let state = app.state::<Backend>();
        // Successful identification already queued the initial refresh.
        state.notify.notified().await;
        let mut force = true;
        let mut agent_due = Instant::now();
        let mut thought_due = agent_due;
        loop {
            let mut wait = Duration::from_secs(10);
            if windows::visible(&app) && state.signed_in() && state.auth.try_lock().is_ok() {
                let (epoch, turn, refresh, idle) = {
                    let s = state.data.lock().unwrap();
                    (
                        s.epoch,
                        s.turn,
                        force || !s.loaded || s.status == "offline",
                        s.pending.is_none(),
                    )
                };
                let agent = refresh || Instant::now() >= agent_due;
                let thought = refresh || Instant::now() >= thought_due;
                let sync = agent && idle;
                let api = &state.api;
                let (room, profile, mind, chat) = tokio::join!(
                    api.get(epoch, "room"),
                    async {
                        if sync {
                            Some(api.get(epoch, "agents/active").await)
                        } else {
                            None
                        }
                    },
                    async {
                        if thought {
                            Some(api.get(epoch, "thoughts/latest").await)
                        } else {
                            None
                        }
                    },
                    async {
                        if sync {
                            Some(history(api, epoch).await)
                        } else {
                            None
                        }
                    }
                );
                let errors = [
                    room.as_ref().err(),
                    profile.as_ref().and_then(|v| v.as_ref().err()),
                    mind.as_ref().and_then(|v| v.as_ref().err()),
                    chat.as_ref().and_then(|v| v.as_ref().err()),
                ];
                if errors.contains(&Some(&Error::Expired)) {
                    state.failure(&app, epoch, Error::Expired);
                } else if matches!(chat, Some(Err(_)))
                    || (matches!(room, Err(Error::Offline))
                        && chat.is_none()
                        && api.get(epoch, "meta/ping").await.is_err())
                {
                    // The room, profile and thought endpoints can fail independently
                    // of chat. Probe liveness only when no history request ran.
                    state.failure(&app, epoch, Error::Offline);
                } else {
                    if agent {
                        agent_due = Instant::now() + Duration::from_secs(30);
                    }
                    if thought {
                        thought_due = Instant::now() + Duration::from_secs(60);
                    }
                    if room.is_ok() {
                        wait = Duration::from_secs(2);
                    }
                    state.edit(&app, epoch, agent, |s| {
                        // A room poll can reveal a switch before the next history poll.
                        // Keep the old name and transcript together until both refresh.
                        let current = s.turn == turn && s.pending.is_none();
                        let room = room.unwrap_or_default();
                        if s.room_changed(&room) && (!current || chat.is_none()) {
                            if current {
                                state.notify.notify_one();
                            }
                            return;
                        }
                        s.room = room;
                        if current {
                            if let Some(Ok(chat)) = chat {
                                let profile =
                                    profile.and_then(Result::ok).map(|mut v| v["agent"].take());
                                s.select_agent(chat.agent_name, profile);
                                s.reconcile(chat.messages);
                            }
                            if let Some(res) = mind {
                                s.thought = res
                                    .map(|mut v| v["latest_thought"].take())
                                    .ok()
                                    .filter(|v| {
                                        name(&v["agent_name"])
                                            .is_none_or(|n| Some(n) == s.agent_name.as_deref())
                                    })
                                    .unwrap_or_default();
                            }
                        }
                        s.status = if s.loaded || s.pending.is_some() {
                            "online"
                        } else {
                            "offline"
                        };
                    });
                }
            }
            force = tokio::select! {
                _=state.notify.notified()=>true,
                _=sleep(wait)=>false,
            };
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(text: &str) -> Message {
        Message {
            text: text.into(),
            from_agent: true,
            timestamp: "2026-01-02T01:00:00Z".into(),
        }
    }

    #[test]
    fn conversation_switch_drops_previous_profile_and_suppresses_old_reply_alerts() {
        let mut s = Snapshot::empty(1, 0, "online");
        let old = json!({"id": "a", "name": "Ari"});
        s.select_agent(Some("Ari".into()), Some(old.clone()));
        s.reconcile(vec![line("Earlier chat")]);
        s.thought = json!({"thought": "Private thought"});
        s.room = json!({"agent_name": "Ari"});
        assert!(s.room_changed(&json!({"agent_name": "Nova"})));
        s.select_agent(Some("Nova".into()), Some(old));
        s.reconcile(vec![line("Other chat")]);
        assert_eq!(s.agent_name.as_deref(), Some("Nova"));
        assert!(s.agent.is_null() && s.thought.is_null() && s.room.is_null());
        assert_eq!(s.reply_seq, 0);
        s.select_agent(None, Some(json!({"id": "b", "name": "Nova"})));
        assert_eq!(s.agent["id"], "b");
        assert!(s.loaded);
    }

    #[test]
    fn missing_names_fall_back_to_the_profile_then_the_room() {
        let mut s = Snapshot::empty(1, 0, "online");
        s.room = json!({"agent_name": "  Mei  "});
        s.select_agent(None, Some(json!({"name": " "})));
        assert_eq!(s.agent_name.as_deref(), Some("Mei"));
        s.select_agent(None, Some(json!({"name": "  Alex  "})));
        assert_eq!(s.agent_name.as_deref(), Some("Alex"));
        s.disconnect();
        assert_eq!(s.agent_name.as_deref(), Some("Alex"));
    }

    #[test]
    fn transcript_preserves_verbatim_user_text_and_agent_replies() {
        let line = |original: &str, from_agent: bool| {
            Message::from(StoredMessage {
                message: "stored".into(),
                original_message: Some(original.into()),
                from_agent,
                timestamp: String::new(),
            })
        };
        assert_eq!(line("verbatim", false).text, "verbatim");
        assert_eq!(line("", false).text, "stored");
        assert_eq!(line("verbatim", true).text, "stored");
    }

    #[test]
    fn job_pose_arrives_with_its_reply_and_cannot_replay_on_refresh() {
        let mut s = Snapshot::empty(1, 0, "online");
        s.agent = json!({"global_expression":"neutral_listening"});
        s.reconcile(vec![]);
        let result = json!({"response":"That's disappointing.","expression":"sad"});
        let lines = vec![line("That's disappointing.")];
        s.reconcile_reply(lines.clone(), &result);
        assert_eq!(s.reply_seq, 1);
        assert_eq!(s.agent["global_expression"], "sad");
        s.agent["global_expression"] = json!("thinking");
        s.reconcile_reply(lines, &result);
        assert_eq!(s.reply_seq, 1);
        s.reconcile_reply(vec![line("A more recent reply")], &result);
        assert_eq!(s.agent["global_expression"], "thinking");
    }

    #[test]
    fn reconnect_replaces_history_without_double_notification() {
        let mut s = Snapshot::empty(1, 0, "online");
        s.reconcile(vec![line("Earlier reply")]);
        assert_eq!(s.reply_seq, 0);
        s.room = json!({"enabled":true});
        s.disconnect();
        assert_eq!(s.status, "offline");
        assert!(s.room.is_null());
        let messages = vec![line("Earlier reply"), line("New reply")];
        s.reconcile(messages.clone());
        s.reconcile(messages);
        assert_eq!(s.reply_seq, 1);
        assert_eq!(s.messages.unwrap().len(), 2);
    }

    #[test]
    fn both_windows_share_one_pending_slot() {
        let mut s = Snapshot::empty(1, 0, "online");
        s.user = Some(User {
            id: "test".into(),
            username: "test".into(),
            guest: true,
        });
        s.reconcile(vec![]);
        assert!(s.begin("First".into()).is_ok());
        assert!(s.begin("Second".into()).is_err());
        assert_eq!(s.pending.as_ref().unwrap().text, "First");
        assert_eq!(s.turn, 1);
    }
}
