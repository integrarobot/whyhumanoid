# Prepare a Deployment Planner project from your agent

This connection can help prepare a project you lead for your company or a client. Use your own project context; do not assume access to every earlier conversation or file in your AI account.

## Connect and choose a project

1. Sign in at https://whyhumanoid.com/app/#planner and create the project. Set the deployment client separately from your integration organisation.
2. Add a remote MCP connector in ChatGPT or Claude, where your account supports custom connectors. Use `https://whyhumanoid-premium.javier-198.workers.dev/mcp/planner` and OAuth authentication. The server publishes OAuth discovery and dynamically registers public clients; no key belongs in the conversation.
3. Follow the Why Humanoid? sign-in and consent screen. Choose exactly one client project. Read is preselected; draft editing, private media transfer, report requests and premium catalogue access are separate choices. Approve only a connection you started and recognise the displayed callback host. The client name is supplied by the connecting application, not an endorsement.
4. Give your agent the project link, the relevant brief and the files or sources you are authorised to share. Ask it to read the project and its schema before writing. Review the saved project in the browser; use “Refresh saved project” when your Planner was already open.
5. Revoke the connection in Agent access, or revoke its project grant under Export and agent access. Revocation is enforced on the next request, including token refresh. A connection is confined to the selected project; create another connection and consent for another client.

For clients with explicit Bearer-key settings, the existing `/mcp` endpoint and API keys remain supported. Create a key in Agent access, then grant its project permissions under Export and agent access. Existing keys do not gain private write access automatically. Reconnect after permission changes to refresh the visible tool list. ChatGPT's web connector uses OAuth rather than a custom API-key field.

Example instruction:

> Use this Why Humanoid? project and the brief I have shared. Complete the context for the deployment client, add the tasks and requirements supported by the brief, and attach the photos and short video I supplied if your tools can transfer them. Keep unknowns open, retain existing information and show what is missing before preparing a report request. Do not pay or approve a pilot.

## Project tools

A read grant exposes `get_deployment_plan` and `get_deployment_plan_gaps`.

A draft grant adds `get_deployment_plan_schema`, `edit_deployment_plan` and `prepare_deployment_report`. `edit_deployment_plan` accepts a JSON string containing `revision`, a unique `operation_id`, `source_note`, an optional `context` patch and up to 20 `items`. An item has `kind`, `data` and optionally `id` to edit an existing record, `client_id` for a new local alias and `due_on` for dated records. Refer to a new item in the same batch as `@client_id`. Fields not included are preserved. Read the canonical schema; do not invent field names. These are drafts, not accepted decisions or measured results. Editing a record resets its review status to its initial draft state.

Use the same retry key and identical payload after a network interruption. A changed payload requires a new key and the current revision. A stale revision is rejected without partial writes.

A media grant adds `attach_chatgpt_project_file`, `begin_deployment_media`, `upload_deployment_media_chunk` and `complete_deployment_media`. Provide the actual file's name, MIME type, length, SHA-256, task id and source note. Transfer zero-based chunks of 32768 bytes, base64 encoded, except the final shorter chunk. Completion checks bytes, hash and basic file signature against the current project revision. Supported types: PNG, JPEG, WebP, MP4, WebM and QuickTime. Limits: 20 MiB/file, 12 files and 64 MiB per project.

In ChatGPT hosts supporting native file inputs, use `attach_chatgpt_project_file` with the actual chat attachment. The tool declares `openai/fileParams`; ChatGPT supplies `download_url` and `file_id`, with optional `mime_type` and `file_name`. The server downloads the original bytes, computes the hash and stores the file against the task and current revision. Reuse the operation id and file id after interruptions; temporary URLs may change. Only HTTPS OpenAI file-service hosts (`oaiusercontent.com` and its subdomains, or `files.openai.com`) are accepted; redirects are refused. A host using another file service must use the web form. Temporary URLs are never stored.

File transfer support differs between AI clients. Claude custom connectors currently do not support beta file transfers; use the project web form if your client cannot supply an attachment. The [OpenAI file-input contract](https://developers.openai.com/plugins/reference) and [Claude connector limits](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) describe host capabilities; a custom connection alone does not grant access to chat history or files. Never claim a file was attached after only mentioning its name or URL. Uploading is not visual analysis or validation of robot performance.

## Acceptance-trial drafts from a published benchmark result

A read grant also exposes `get_acceptance_trial_drafts`. A draft grant adds `create_acceptance_trial_draft`, `update_acceptance_trial_draft` and `delete_acceptance_trial_draft`. A draft plans the customer's own acceptance trial for one task of the project, starting from one published result of the [evaluated configurations](https://whyhumanoid.com/benchmarks/) (`res-…` id). There is one draft per task. Read the project revision first.

- Send only `task_item_id`, `result_id` and, optionally, owner fields in `data_json`: `title`, `objective`, `required_output`, `objects_variations`, `action_sequence`, `target_time` (`{ value, unit: seconds | minutes | hours }`), `measure`, `threshold`, `trials_planned`, `human_preparation`, `allowed_interventions`, `recovery`, `damage_rejection_criteria`, `conditions`, `stop_criteria`, `unanswered_questions`, `notes`. Each read returns the same list with labels and prompts as `fields`, and `open_fields` lists the plan fields still empty. Leave unknown values out; null clears a field. The server resolves and freezes the evidence reference; evidence fields sent by a client are refused.
- The task is frozen with the draft. Each read reports `task.status`: `unchanged`, `changed` (with the changed task fields) or `removed`. A changed task is never rebound automatically: send `acknowledge_task_change: true` only after the user has reviewed the draft against the task as it is now. A draft whose task was removed can be read, exported or removed, but not edited (`task_removed`).
- `threshold` (`{ comparator: at_least | at_most, value, unit }`) is the customer's own criterion. Enter it only from what the user states; never copy a source value into it. Suggested defaults are returned with their provenance and are not thresholds or recommendations.
- Each read reports the reference's status now: `unchanged`, `changed` (with the differing fields of the result, its protocol, its configuration or its documented comparisons), `withdrawn` or `unavailable` when the published evidence cannot be read. Unavailable is not unchanged.
- A draft never accepts or validates the task. A source result does not transfer to the customer's robot, site or task; progress is not completion and preference is not success.
- The owner can read the same drafts at `GET /v1/planner/cases/<case>/acceptance-trials` and download them as private JSON at `/acceptance-trials.json`.

A separately selected request grant exposes `request_deployment_report`. Use it only when the user asks to submit the reviewed information and acknowledges the scope. It submits information to the existing review process; it never creates a purchase, charges a payment method or approves the report. The human can also request the report in the project web interface.

The Planner requires an active subscription or an active case entitlement for these extended project tools. Catalogue access does not confer access to other private projects. Client collaboration and invitations are separate from this delivery.
