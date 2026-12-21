A team launched a private instance of a web challenge. Less than three minutes later, the following user agent appeared in its HTTP traffic:

```http
User-Agent: Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OpenCode-User/1.0; +https://opencode.ai
```

A few more minutes passed and the team submitted the correct flag.

The funny part is that this was a strictly no-AI CTF. The less funny part is how often I ended up seeing variations of this exact situation.

By the end of BSides Algiers 2026 and the subsequent reviews, 173 teams had been removed from the competition. I had spent much of the event investigating suspicious activity, correlating traffic from different parts of our infrastructure and reviewing individual cases.

The investigation pipeline was powered by Claude Opus 5.5.

Yes, I'm aware of the irony.

{{fig-01-opening-numbers.html}}

## Why a no-AI CTF?

BSides Algiers 2026 was organized by Shellmates, with both online and onsite participants. We had a strict no-AI rule. Frontier models can now solve certain challenges in a minute or two that would take experienced players much longer. When the point of a CTF is to learn cybersecurity, having an agent solve everything for you defeats the purpose.

I use AI myself, but this was a competition with a specific set of rules. I had prepared anti-cheating measures beforehand and expected people to break those rules. I just didn't expect it to happen on this scale.

## Before the event: getting some visibility

One of our data sources was a modified version of the CTFWarden plugin for CTFd. It gave me a useful starting point for investigations: device associations, selected client-side events, API token activity and honeypot submissions.

That kind of information is useful when someone is interacting with the scoreboard. It doesn't necessarily tell you what they are doing on the application that they're supposed to exploit. A participant might launch a challenge, hand the URL to an agent, wait for it to finish and then submit the flag. Much of that interaction happens outside CTFd.

I also prepared honeypots in four of my challenges: Bureaucracy, Sing the Access, mechanical keyboard and rock paper scammed.

The idea was to include fake flags in parts of pages that weren't normally visible to someone playing the challenge. A tool reading the underlying text or processing the response programmatically could encounter things that a conventional browser interaction wouldn't expose. Those strings weren't valid flags and didn't award any points.

If one appeared in a team's submissions, it was a good reason to take a closer look. It was not necessarily a reason to ban the team.

There is a fairly important distinction here. Inspecting HTML, analyzing responses and scripting interactions are normal activities in a CTF. I didn't want those activities themselves to become violations of the rules. A honeypot submission by itself cannot establish that a language model was involved.

These signals were particularly useful for narrowing down a large candidate pool. Later, I wanted to be able to answer much more specific questions about what had happened.

## Watching the challenges, not just the scoreboard

CTFd gave me information about accounts, submissions and private challenge instances, but most of the actual challenge interaction happened elsewhere.

Some challenges ran as shared services in Kubernetes. Others ran in per-team containers on a separate VM, and a few had dedicated VMs. This is the part of the infrastructure that mattered to the investigation.

{{fig-02-infrastructure.html}}

The existing logs were useful, but they didn't always have enough information to tell me who was behind a request. I expanded the monitoring during the event to capture traffic from the per-team instances VM, the Kubernetes gateway and an independent challenge VM.

I deliberately kept packet capture off CTFd itself to avoid collecting sensitive participant information such as passwords. Its existing logs and database records were enough.

Instead of transferring entire packet captures to my laptop, I collected summaries of the traffic and used those alongside the existing logs. This produced over 5.2 million parsed records. By the end, the working archive was around 3.9 GB.

{{fig-03-collection-scale.html}}

These are parsed records, not unique requests. The captures started during the competition and covered about 40% of its duration. Earlier investigations relied on the logs already available.

## Putting the information together

The tricky part was connecting challenge traffic to the team responsible for it. A request in an application log might show the gateway's address rather than the participant's. By matching it with the gateway logs, I could often recover the missing context.

Private instances made attribution easier, since each belonged to a specific team. The complication was that they were disposable, and their tracker entries disappeared after deletion. I used archived instance creation and lifecycle records to reconstruct ownership, which let me investigate traffic even after the original container was gone.

{{fig-04-correlation.html}}

This gave me a way to connect requests to a team's investigation, even when the live instance no longer existed.

### The agentic investigation pipeline

There was far too much information for me to inspect every record manually.

I operated an agentic investigation pipeline powered by Claude Opus 5.5. It took the collected logs, packet summaries, CTFd data, instance ownership records and my investigative instructions as inputs. It helped develop analysis scripts, correlated records from different sources, looked for suspicious patterns and assembled individual evidence reports.

I am treating it as a black box in this article because the interesting part is what went into it, what came out of it and how the results were used.

The operation involved 37 analysis and monitoring scripts, ranging from packet summarization and collection to ownership reconstruction, traffic correlation and per-team evidence reports.

{{fig-05-pipeline.html}}

There was no automatic ban based on a model's interpretation of suspicious traffic. Every enforcement decision went through me. When a case looked convincing, I reviewed the relevant evidence, and when the evidence was too weak or an alternative explanation made sense, I could discard the finding or request more context.

An agent can make a very convincing technical mistake. I got to see several examples of that during the event, so relying on its conclusions without checking the underlying records was not an option.

## What the investigations actually looked like

The following examples use anonymized and condensed excerpts from the archived investigation records. Times are relative to the beginning of each example. Identifying addresses, instance names, authentication data and flag values have been removed. Where a line is labeled as a summary, it represents a condensed observation rather than an original raw log line.

The cases illustrate different forms of traffic evidence. They do not all have the same evidential strength.

### 1. OpenCode on a private instance

The user agent in the introduction came from an investigation of Pickle Forge, one of the per-team challenges.

I had previously come across the team because of honeypot submissions, but those submissions alone weren't a sufficient basis for enforcement. Later, a sweep of the challenge traffic uncovered the following sequence:

```text
+00:00  [CTFd]    Private instance requested
+00:00  [Worker]  Container created

+02:43  [HTTP]    GET /
                  Host: <private-instance>
                  X-Forwarded-For: <team-client>
                  UA: Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OpenCode-User/1.0; +https://opencode.ai

+02:52  [HTTP]    GET /login
                  UA: OpenCode-User/1.0 (same full UA as above)

+03:02  [HTTP]    GET /
                  UA: curl/8.23.0

+10:56  [CTFd]    Pickle Forge: correct submission
+10:58  [Worker]  Instance removed
```

Here I had an explicit product identifier on the team's own private challenge, traffic associated with a participant's connection, and a successful submission afterwards.

That's substantially more informative than seeing a generic Python script or a participant using curl. Both are perfectly ordinary tools for this kind of challenge.

It also shows why it was worth revisiting a team that had initially been considered a weak candidate. New evidence can change the situation completely.

### 2. An AI application on a participant's phone

The investigation of an onsite team was particularly interesting because it involved a request from a player's own mobile connection.

On a shared typing challenge, I found this sequence after correlating the application and gateway logs:

```text
+0.000s  GET /
         Client: <mobile-client>
         UA: Mozilla/5.0 ... Chrome/137 ...

+0.452s  GET /static/favicon.svg
         Client: <mobile-client>
         UA: ChatGPT/1.2026.335 (Android 17; <device redacted>)

+~7s     GET /
         Client: <AI-service network>
         UA: ChatGPT-User/1.0
```

The browser-like first request was consistent with a link preview. A request carrying the ChatGPT Android app's user agent then appeared from the same mobile connection, followed shortly afterwards by a request from a service associated with ChatGPT.

The mobile address was associated with one player in CTFd's tracking records. That mattered because several onsite teams shared the venue's public IP address, and attributing traffic solely through that address would have been a mistake.

There were also honeypot submissions in the team's earlier activity, and a correct flag for the typing challenge followed approximately 25 minutes after the app-related traffic.

{{fig-06-device-and-service.html}}

The sequence is much more useful than seeing ChatGPT-User request a shared public challenge from a cloud IP with no connection to an individual participant. It shows how a device-side request can provide the context otherwise missing from server-side AI traffic.

It doesn't tell me exactly what the participant typed into a chat or what the model returned. That isn't something the traffic records can establish.

### 3. A sandbox connecting to a private pwn instance

In another case, a team launched a private pwn instance. A connection to its private hostname then appeared from an address associated with an Anthropic code-execution sandbox.

```text
+00:00  [Worker]   Created private pwn container

+05:06  [Network]  Source: <sandbox network>
                   Observed hostname: <private-pwn-instance>
+05:06  [HAProxy]  Source: <same network>
                   Backend: <same instance>

+30:01  [Worker]   Instance removed

+46:32  [CTFd]     Correct submission
```

No connection from one of the team's known addresses was found for that particular instance in the available records.

What made this interesting wasn't just where the connection came from. It was the fact that it targeted this team's specific private instance, followed by a successful submission from its owner.

The logs didn't show what happened inside the sandbox. The decision was based on the connection, instance ownership and the subsequent solve.

### 4. A crawler visiting a challenge that no longer existed

This one was fun.

A team launched a private instance of Sing the Access, which was deleted around ten minutes later. Roughly sixteen hours after its creation, several connection attempts to that same private hostname appeared from a network associated with an AI search crawler.

```text
+00:00       [Worker]  Created private instance
+00:10:33    [Worker]  Removed instance

+16:08:43    [Network] Observed hostname: <deleted private instance>
                       Source: <crawler network>
+16:08:43    [Network] Observed hostname: <same instance>
                       Source: <crawler network>
+16:08:44    [Network] Two additional connection attempts (same hostname)
```

A later review found similar crawler activity on another private hostname belonging to the same team, as well as earlier honeypot submissions.

The live tracker could no longer tell me who owned those deleted instances. Reconstructing ownership from earlier lifecycle records was what made it possible to put these requests into the context of a specific investigation.

{{fig-07-deleted-instance.html}}

I could establish that the service had received the private hostname, not that it had retrieved the flag. The repeated activity and the ownership records were what made this case worth investigating.

### 5. When an agent announces itself

One of the Warden rules recorded requests carrying agent-related Web Bot Auth headers.

In one case, an agent-related event was followed by four successful submissions from the very same observed client address:

```text
+00:00  [Warden]  automation
                  agent signature header (unverified)
                  Client: <agent-client>

+03:08  [CTFd]    Correct submission
                  Client: <agent-client>

+04:12  [CTFd]    Correct submission
                  Client: <agent-client>

+06:17  [CTFd]    Correct submission
                  Client: <agent-client>

+08:38  [CTFd]    Correct submission
                  Client: <agent-client>
```

The investigation also found repeated events of that kind and honeypot submissions from the associated agent network.

The Warden event explicitly said that the signature header was unverified. A header can be sent by anybody, so I didn't treat it as a cryptographically authenticated identity. The more useful observation was that the source associated with the agent-related events was also making authenticated submissions on behalf of the team.

This is another example of why combining application-side and scoreboard-side evidence mattered.

### 6. ChatGPT gets the URL, then a solver appears

On Sing the Access, an investigation started with ordinary browsing by a participant. The recorded activity included visiting several application pages but no attempt at the document-upload portion of the exploit at that stage.

The following sequence then appeared:

```text
+00:00  [Worker]  Private instance created

+02:05  [HTTP]    <team-client>
                  Browser requests application pages

+04:00  [HTTP]    ChatGPT-User/1.0
                  GET / and /session
                  Host: <private-instance>

+04:16  [HTTP]    OAI-SearchBot
                  GET /robots.txt
                  Host: <private-instance>

+05:25  [HTTP]    <team-client>
                  UA: Ghostwriter-CTF-Solver/1.0
                  Summary: uploads document, requests conversion,
                           retrieves result

+07:59  [HTTP]    <team-client>
                  UA: Mozilla/5.0 CTF-Solver
                  Summary: repeats the same chain

+08:41  [CTFd]    Correct submission
```

{{fig-08-url-to-solver.html}}

A custom solver written by a participant isn't evidence of cheating. If anything, writing solvers is one of the things people are supposed to do in a CTF.

What made this sequence interesting was the private URL being accessed by identifiable AI-associated clients, and then a working script appearing from the participant's side shortly afterwards.

It was the combination that mattered. The unusual solver user agent on its own wouldn't have been enough.

## What about the honeypots?

When I looked at the results afterwards, the numbers illustrated why I found honeypots useful but didn't want to rely on them as the main enforcement mechanism.

Among the 92 active teams retrospectively categorized as removed for AI-related activity, 59 had submitted at least one honeypot value. Among the 297 active teams that were not removed, 74 had also submitted one.

{{fig-09-honeypot-overlap.html}}

Honeypot submissions were much more common in the AI-related removal group. But a quarter of the teams that weren't removed had hit them too.

These groups were created through the investigation process, not through a controlled experiment. Some of the teams that weren't removed might also have cheated without being detected. The comparison does not tell us the true false-positive rate or the accuracy of honeypots as an AI detector.

It does make a practical point: if I had simply banned everybody who submitted a decoy, I would have made many more enforcement decisions on a single ambiguous signal.

Honeypots helped me decide where to look. The traffic and investigation records helped me decide what to do.

## Investigating people, not just matching signatures

I also investigated ban evasion, duplicate accounts and flag sharing. In a few cases, users returned with a new account shortly after a ban, which could be connected to earlier activity. Shared addresses alone weren't enough to establish that two accounts belonged to the same person.

A strange user agent, a cloud IP or an automated script doesn't automatically establish cheating. Shared networks and browser extensions can produce misleading signals. A request to a private hostname can establish that it reached a service without proving what the participant received from that service. I needed enough context to connect the activity to the right team before acting on it.

I wanted to be able to explain an enforcement decision if a team challenged it. I couldn't do that by handing somebody an IP address and a percentage generated by an agent.

### Making the decisions

Over the course of the operation, I estimate that around 230 teams were sufficiently suspicious to warrant closer investigation. That is not a count of verified violations. I didn't want every candidate to turn into a ban.

I reviewed the evidence for the enforcement decisions individually. That meant examining what the team had done, what could be attributed to it, how the different events were related and whether there was another reasonable explanation.

The investigation also continued after a ban. By my recollection, around 60 teams contested decisions through appeals or tickets. I reviewed their explanations against the evidence and provided the findings relevant to their cases. Some involved the actions of a teammate rather than the person who had opened the ticket.

Five bans were reversed, and three initially banned teams were subsequently hidden instead. In other cases an individual claim was withdrawn or corrected, while the remaining evidence still supported the decision to remove the team.

The operation wasn't a measurement of the true number of teams that cheated. It was an investigation with finite visibility and different strengths of evidence. Some traffic could not be attributed, some cases were ambiguous, and I am sure the system didn't see everything.

{{fig-10-enforcement-timeline.html}}

## The final numbers

There were 455 teams with at least one accepted solve. Of those, 158 were eventually removed, which is approximately 34.7%. Counting accounts that were removed before they solved anything, the total was 173: 169 bans and four teams hidden from the scoreboard.

That total includes non-AI-related violations such as flag sharing and ban evasion. It would be misleading to describe all 173 as separate, directly proven cases of AI usage.

One of the results that stood out to me afterwards was the distribution of first bloods. Of the 62 challenges with recorded first bloods in the analysis, 50 first bloods had originally gone to teams that were subsequently removed.

Removed teams also accounted for 4,408 of the 7,173 accepted team-challenge solves used in the retrospective calculation.

{{fig-11-first-bloods-and-solves.html}}

I expected the anti-cheating side of the CTF to take some work. I wasn't expecting to spend almost three days immersed in traffic logs, building more visibility as the event progressed and checking appeals afterwards.

It was exhausting, and I barely slept. Honestly, it was also one of the most interesting things I got to work on during the event.

What I took away from it is that a no-AI rule is easy to write, but much harder to enforce. Looking for a couple of suspicious user agents is a starting point. Having enough context to explain who made a request, which instance was involved and what happened afterwards is the part that takes work.

And ultimately, an investigation tool is only useful if somebody is willing to question the evidence it produces.

{{fig-12-final-summary.html}}
