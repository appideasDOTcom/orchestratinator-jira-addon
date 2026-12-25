# Jira

Lets your agents work with the issues in your Jira Cloud site: find what needs doing, file what they find, and keep each issue up to date as they go. Jira's own screens now call an issue a **work item** and a project a **space**.

This add-on is not made or endorsed by Atlassian. Jira is a trademark of Atlassian.

## What it does

You can ask an agent to:

- **Find work.** "What is assigned to me in PROJ?" It searches with JQL, Jira's own query language (`project = "PROJ" AND assignee = currentUser()`), and can read any issue and its comments.
- **File an issue.** "File a bug in PROJ for the login failure." It asks Jira which kinds of issue the space takes, and never picks a space for you.
- **Comment.** "Tell them on PROJ-123 that the fix is in."
- **Edit an issue.** It can change the summary, the description and the labels.
- **Take an issue, or hand it on.** It can assign an issue to your account, to nobody, or to someone else by their Atlassian account id.
- **Move an issue.** "Move PROJ-123 to In Review." It uses the moves your workflow allows from the issue's present status.

Each time an agent wants to use one of these, you see the tool's name and what it is about to send, as with any other tool.

What it does not do: delete anything, fill in the extra fields some workflow moves ask for, keep formatting (text goes in and comes out as plain paragraphs), or handle attachments. It works with Jira Cloud only, at an `atlassian.net` address.

## Set it up

Press **Settings** on its card and fill these in:

| Setting | What to put there |
|---|---|
| **Jira site** | Your Jira Cloud address, like `your-team.atlassian.net` |
| **Email** | The email address of your Atlassian account |
| **API token** | A token from [your Atlassian account](https://id.atlassian.com/manage-profile/security/api-tokens). Atlassian makes every token expire, within a year at most. When yours does, the add-on says the token was refused: make a new one and save it here |
| **Cloud ID** | Leave it empty, unless your token was made with scopes |

The agents act as the account the token belongs to, and can see and change what that account can.

**A token with scopes** limits what the token can do, and is the safer kind. The add-on needs to read and write issues and to read users: in Atlassian's list of scopes these are `read:jira-work`, `write:jira-work` and `read:jira-user`. Then fill in **Cloud ID**. Atlassian explains [how to find your Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/). The add-on checks that the Cloud ID and the Jira site are the same site before it changes anything.

If you reach the internet only through a company proxy, this add-on cannot connect.

## What it connects to

- **Your own site at `atlassian.net`**, when the Cloud ID is empty.
- **`api.atlassian.com`**, when the Cloud ID is filled in. This is Atlassian's address for tokens with scopes.

It sends your email and API token to that one address with every request, as Atlassian's API requires, along with whatever the agent asked for: a search, an issue's key, the text of a new issue or comment. It talks to no other site, reads no file on your computer and keeps nothing between requests.

## License

MIT
