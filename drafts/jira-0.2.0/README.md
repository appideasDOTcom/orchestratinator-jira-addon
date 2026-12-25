# Jira

Lets your agents work with the issues in your Jira Cloud site: find what needs doing, file what they find, and keep each issue up to date as they go. Jira's own screens now call an issue a **work item** and a project a **space**.

The tools are Atlassian's own, from the server Atlassian runs for AI agents. This add-on signs you in to it and gives your agents thirteen of its tools. The add-on itself is not made or endorsed by Atlassian. Jira is a trademark of Atlassian.

## What it does

You can ask an agent to:

- **Find work.** "What is assigned to me in PROJ?"
- **File an issue.** "File a bug in PROJ for the login failure."
- **Comment.** "Tell them on PROJ-123 that the fix is in." An agent can also edit a comment that is already there.
- **Edit an issue.** Its summary, description, labels, priority and other fields.
- **Take an issue, or hand it on.** "Assign PROJ-123 to Robin."
- **Move an issue.** "Move PROJ-123 to In Review."

The add-on does not delete issues or handle attachments. When an agent changes labels, it sends the whole new list, so a label it leaves out is removed.

## What agents do without asking

On the floors you tick, your agents find, read, file, edit, assign, move and comment on issues **without asking you each time**.

An agent can add a comment without asking, and asks before it changes one: Jira keeps no copy of a comment's old text. It also asks before it sets who can see a comment.

On a service desk space, a comment may be visible to your customer, and one an agent adds without saying who may see it does not ask first.

This holds when you add Jira from the public list. Added from a folder or a zip, every tool asks. An agent that asks before it uses a tool shows you the tool's name and what it is about to send.

**Text other people write in Jira reaches your agents.** An issue or a comment can hold words meant to steer an agent, and the agent can then change issues as you. Tick only the floors that need Jira.

## Set it up

Press **Add and sign in**. Your browser opens Atlassian's page. Choose the site your agents should use and accept. There is no address, email or token to type, and nothing to fill in under Settings.

If its card later shows **Sign in**, you are no longer signed in. Press it to do the same again.

The agents act as you, and can see and change what you can in Jira on the sites you chose.

**If your company manages your Atlassian account**, an administrator may have to allow this connection first. Atlassian explains [the settings an administrator has](https://support.atlassian.com/security-and-access-policies/docs/control-atlassian-rovo-mcp-server-settings/).

It works with Jira Cloud only.

## What it connects to

**`atlassian.com`**, at two addresses:

- **`auth.atlassian.com`**, where you sign in, in your browser.
- **`mcp.atlassian.com`**, Atlassian's server for AI agents. It receives whatever the agent asked for: a search, an issue's key, the text of a new issue or comment.

This add-on holds no program of its own. Atlassian can change what its tools do without a new version of this add-on.

## License

MIT
