# Prepare a Deployment Planner project from your agent

This connection can help prepare a project you lead for your company or a client. Use your own project context; do not assume access to every earlier conversation or file in your AI account.

## Connect and choose a project

1. Sign in at https://whyhumanoid.com/app/#planner and create the project. Set the deployment client separately from your integration organisation.
2. In Agent access, create a key. Configure it as the Bearer credential for the remote MCP server at `https://whyhumanoid-premium.javier-198.workers.dev/mcp`, using your AI client's supported connection settings. Do not paste the key into a conversation.
3. In the project's Export and agent access section, grant that key access to this case. Read is the default. Draft editing, private media transfer and report requests are separate choices. Reconnect your MCP client to refresh its displayed tools after changing permissions. Revocation is enforced on the next request.
4. Give your agent the project link, the relevant brief and the files or sources you are authorised to share. Ask it to read the project and its schema before writing.

Example instruction:

> Use this Why Humanoid? project and the brief I have shared. Complete the context for the deployment client, add the tasks and requirements supported by the brief, and attach the photos and short video I supplied if your tools can transfer them. Keep unknowns open, retain existing information and show what is missing before preparing a report request. Do not pay or approve a pilot.

## Project tools

A read grant exposes `get_deployment_plan` and `get_deployment_plan_gaps`.

A draft grant adds `get_deployment_plan_schema`, `edit_deployment_plan` and `prepare_deployment_report`. `edit_deployment_plan` accepts a JSON string containing `revision`, a unique `operation_id`, `source_note`, an optional `context` patch and up to 20 `items`. An item has `kind`, `data` and optionally `id` to edit an existing record, `client_id` for a new local alias and `due_on` for dated records. Refer to a new item in the same batch as `@client_id`. Fields not included are preserved. Read the canonical schema; do not invent field names. These are drafts, not accepted decisions or measured results. Editing a record resets its review status to its initial draft state.

Use the same retry key and identical payload after a network interruption. A changed payload requires a new key and the current revision. A stale revision is rejected without partial writes.

A media grant adds `begin_deployment_media`, `upload_deployment_media_chunk` and `complete_deployment_media`. Provide the actual file's name, MIME type, length, SHA-256, task id and source note. Transfer zero-based chunks of 32768 bytes, base64 encoded, except the final shorter chunk. Completion checks bytes, hash and basic file signature against the current project revision. Supported types: PNG, JPEG, WebP, MP4, WebM and QuickTime. Limits: 20 MiB/file, 12 files and 64 MiB per project.

File transfer support differs between AI clients. A custom MCP connection does not automatically make chat attachments available to tools. If your client cannot send bytes, use the project's web upload form. Never claim a file was attached after only mentioning its name or URL. Uploading is not visual analysis or validation of robot performance.

A separately selected request grant exposes `request_deployment_report`. Use it only when the user asks to submit the reviewed information and acknowledges the scope. It submits information to the existing review process; it never creates a purchase, charges a payment method or approves the report. The human can also request the report in the project web interface.

The Planner requires an active subscription or an active case entitlement for these extended project tools. Catalogue access does not confer access to other private projects. Client collaboration and invitations are separate from this delivery.
