# @reloadapp/n8n-nodes-deepsearch

This is an n8n community node for [DeepSearch](https://deepsearch.app). It lets n8n workflows and AI agents look up people, companies, vehicles and street addresses, reverse-search images and run sourced web research through the DeepSearch API.

DeepSearch is a research service that finds public information and returns it with the sources it came from. The DeepSearch node gives n8n the same lookups as the DeepSearch app and API: search for a person by name, phone number, email address or username and build a report on them; find a company and build a company report; build a vehicle report from a VIN; build a report on a street address; find where a photo appears online; and research any question with cited sources.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

- [Installation](#installation)
- [Operations](#operations)
- [Credentials](#credentials)
- [Usage](#usage)
- [Example workflows](#example-workflows)
- [Compatibility](#compatibility)
- [Resources](#resources)
- [Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `@reloadapp/n8n-nodes-deepsearch`.

On a self-hosted n8n you can also install it from the command line in your n8n user folder:

```sh
cd ~/.n8n/nodes
npm install @reloadapp/n8n-nodes-deepsearch
```

Restart n8n, then search for **DeepSearch** in the nodes panel.

## Operations

| Resource | Operation      | What the DeepSearch node does                                                                                                                      |
| -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Person   | Search         | Finds people by name, phone number, email address or username. Returns one item per match. A username search can be limited to chosen platforms.   |
| Person   | Get Report     | Builds a sourced report on one person: identity, social profiles, work and public records.                                                         |
| Person   | Ask            | Answers a question about a person from public sources.                                                                                             |
| Company  | Search         | Finds companies by name or website domain. Returns one item per match.                                                                             |
| Company  | Get Report     | Builds a sourced company report: registration, status, people, locations, contact details and news.                                                |
| Vehicle  | Get Report     | Builds a sourced vehicle report from a 17-character VIN: specifications, recalls, safety ratings and history records. It does not identify owners. |
| Address  | Get Report     | Builds a sourced report on a street address: the area, the building, businesses registered there and public mentions. It does not list residents.  |
| Image    | Reverse Search | Finds web pages where a photo appears, and visually similar photos.                                                                                |
| Research | Run            | Researches a question across the web and returns a written report with cited sources. Research takes a few minutes.                                |
| Job      | Get            | Gets a background job's status and, once it has finished, its result. Can wait until the job finishes.                                             |
| Job      | Get Many       | Lists your background jobs, newest first.                                                                                                          |
| Job      | Cancel         | Stops a queued or running background job.                                                                                                          |

Every lookup operation has these options:

- **Simplify** (on by default) returns the result itself. Turn it off to get the full API response with usage, metadata and progress events.
- **Run in Background** starts a DeepSearch job and returns it right away instead of waiting. Read it later with **Job → Get**.
- **Idempotency Key** makes a retry return the original result instead of running and charging again. Map a stable value, such as the ID of the row or event that triggered the workflow.
- **Sandbox** returns a free, fixed test result instead of running a real lookup.

The node can be used as a tool by n8n's AI Agent.

## Credentials

The DeepSearch node uses a DeepSearch API key.

1. Sign in at [deepsearch.app/developers](https://deepsearch.app/developers) and create an API key. Real lookups need a DeepSearch plan or credits; each lookup uses the credits shown in the [API documentation](https://deepsearch.app/api/docs).
2. In n8n, create a **DeepSearch API** credential and paste the key into **API Key**.
3. Save. n8n checks the key with a free request that runs no lookup.

To try every operation without an account or charges, use the public sandbox key `dsk_test_deepsearch`. It returns fixed test results about a sample person, Ada Lovelace, and a sample company.

## Usage

**Search first, then build the report.** A name alone can match many people or companies. Run **Person → Search** or **Company → Search**, pick the right match, and map its fields into **Get Report**: map `name` to **Name**, and under **Additional Fields** map `id` to **Search Result ID**, plus `location`, `primaryUrl` or `domain` where available. Each identifying detail makes the report more accurate.

**Long lookups.** Reports usually finish within a minute or two, and research within a few minutes. The node waits up to 15 minutes for a result. For workflows that should not hold an execution open, turn on **Run in Background**, save the returned job `id`, and read it later with **Job → Get**, optionally with **Wait for Completion**.

**Retries and duplicates.** n8n's **Retry On Fail** setting can repeat a request after a network error. Set an **Idempotency Key** so a retry returns the first result instead of starting a second lookup.

**Errors.** Errors carry DeepSearch's own message and code, for example a revoked key, an account without credits, or an invalid VIN. Turn on the node's **On Error → Continue** setting to receive these as items with an `error` field instead of stopping the workflow.

**Responsible use.** Use DeepSearch only as its [terms](https://deepsearch.app/terms) allow. DeepSearch researches information that is publicly available on the open web. Build workflows where a person reviews the sources before acting on a match, and keep the API key in n8n's credential store. Do not use DeepSearch results for stalking, harassment or automated bulk profiling, or to decide someone's eligibility for credit, housing, employment, insurance or education.

## Example workflows

**Enrich new leads with a company report.** Trigger on a new row in a spreadsheet or CRM → **DeepSearch: Company → Search** with the lead's email domain → **DeepSearch: Company → Get Report** with the first match's `name`, `id` and `domain`, and the row ID as **Idempotency Key** → write `summary`, `industry` and the source URLs back to the row.

**Check a used-car listing.** Form trigger with a VIN → **DeepSearch: Vehicle → Get Report** → send the recalls and history records by email.

**Give an AI Agent research tools.** Add an **AI Agent** node, then add **DeepSearch** as a tool with **Research → Run** and **Company → Search**. The agent can then research questions and cite the sources DeepSearch returns.

**Weekly research digest.** Schedule trigger → **DeepSearch: Research → Run** with **Run in Background** on → **Wait** node → **DeepSearch: Job → Get** with the job `id` → post the `report` and `sources` to Slack.

## Compatibility

Requires n8n 1.0 or later with Node.js 22 or later. Tested with n8n 2.50.9 on Node.js 24.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [DeepSearch API documentation](https://deepsearch.app/api/docs)
- [Create a DeepSearch API key](https://deepsearch.app/developers)
- [DeepSearch support](mailto:support@deepsearch.app)

## Version history

- **0.1.0** — First release: Person, Company, Vehicle, Address, Image, Research and Job resources; API key credential; sandbox mode; background jobs.
