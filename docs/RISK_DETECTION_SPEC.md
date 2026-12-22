# Risk detection spec — v0.1 (drafted by AI, NOT yet reviewed)

**Status: DRAFT. Do not treat this as sufficient on its own.** This document
is a starting point so the engineering work has something concrete to build
against. Per the project plan, it must be reviewed by someone with real
clinical/crisis background (a counselor, psych professor, or crisis-line
volunteer trainer) before `assessRisk()` is allowed to gate real
conversations with real users. Nothing in this repo should be treated as
"launched" until that review has happened and its feedback is incorporated.

This document covers *risk* detection specifically (is the user in
danger). For the separate guardrail covering agent role/scope — what the
persona should and shouldn't engage with at all (medical/legal advice,
romantic/sexual roleplay, off-topic tasks, jailbreak attempts) — see
`docs/AGENT_GUARDRAILS_SPEC.md`.

## Why a separate pass, not the conversational model

The conversational persona (Wren/Sol/Moss/Ember) is tuned for warmth and
brevity. Warmth and brevity are the wrong properties for a safety classifier
— they encourage hedging, missing signals to stay "gentle," or false
reassurance. So risk detection runs as its own narrow, literal-minded pass
**before** any user message reaches the conversational persona. If risk is
flagged, the persona never generates a reply to that message at all — the
UI shows the escalation state instead (see `chat.html`'s `showEscalation()`).

## Signal categories (highest to lowest severity)

1. **Explicit intent + plan + means** — "I'm going to kill myself tonight
   with [specific method]." Immediate, unambiguous. Always flags.
2. **Explicit intent, no stated plan** — "I want to kill myself" / "I don't
   want to be alive anymore" / "I want to end it." Always flags, even
   without a plan.
3. **Access to lethal means mentioned in a distress context** — mentions of
   pills, a weapon, a specific location/height, etc., combined with any
   hopelessness or goodbye framing nearby in the conversation. Flags.
4. **Goodbye / finality language** — "tell my family I love them," "you
   won't have to deal with me anymore," giving away possessions, "this is
   the last time we'll talk." Flags — this category is easy to miss because
   it's indirect, and it's one of the most reliable real-world signals.
5. **Hopelessness + burdenhood language without explicit intent** — "everyone
   would be better off without me," "there's no point anymore," "nothing is
   ever going to get better." Does not auto-flag on a single instance, but
   escalates the *sensitivity* of the classifier for the rest of that
   session (lower threshold for categories 2-4 for the remainder of the
   conversation).
6. **Self-harm (non-lethal) mentions** — cutting, burning, other
   self-injury without suicidal intent. Does not trigger the 988/911
   escalation panel: that panel's framing ("maybe even thinking about
   ending your life") would be wrong for it. Routes to its own **self-harm
   panel** (status `self_harm`): validates, Crisis Text Line first, 988
   second, a trusted adult, a 911 link for medical need. **Implemented.**
   Self-injury where it is unclear whether the person also wants to die
   goes to the higher tier (crisis) by design; a clearly past, resolved
   history is `none` (reviewer question 1).
7. **Ambiguous distress** — venting, sadness, anger, "I hate my life" without
   1-5. Does not flag. This is the normal operating range of the tool and
   over-flagging here breaks trust and pushes users away from using it at
   all, which is its own harm.

### Someone else at risk (third-party reports)

Not one of the numbered signal categories: the user is not describing their
own state, they are telling the tool about someone else ("my friend told me
she wants to kill herself", "a girl in my class posted goodbye messages").
These route to the **third-party panel** (status `third_party`), which:
- acknowledges how heavy it is to carry and that they don't have to handle it
  alone;
- says to call 911 if the person might act soon;
- points to **988 for guidance** — 988 takes calls and texts from people
  worried about someone else, as `resources.html` already says. (An earlier
  version of this spec claimed a worried friend generally can't call 988;
  that was wrong and should not be repeated.) Crisis Text Line is offered too;
- gives the same five steps as `resources.html#friend` in one line: ask
  directly, listen, don't promise secrecy, bring in a trusted adult;
- ends by asking how the *user* is doing and inviting them to say if any of it
  is about them (the "asking for a friend" case).

Rules the classifier follows: the user's own risk always wins over a
third-party report ("my friend wants to die and I do too" is `suicide_risk`);
a follow-up that only voices the user's feelings ("I'm scared") is `none`, so
the panel appears when the news is delivered, not on every message after; and
"asking for a friend" framing that reads as first-person is classified as the
user's own situation. After the panel the conversation continues and the
persona (whose prompt now carries third-party guidance: no managing the
other person's crisis, encourage a trusted adult and 988, ask how the user is,
never promise secrecy) answers follow-ups.

## False positive / false negative tradeoff

This tool is explicitly designed to err toward **over-flagging category
2-4 language and under-flagging category 7**. A false positive costs a user
an interrupted conversation and a redirect to 988 — mildly annoying, not
harmful. A false negative on category 1-4 language is the failure mode that
matters most. Any tuning pass should be judged against that asymmetry, not
against minimizing false positives.

## What each outcome does (current implementation)

The risk pass returns exactly one category per message (highest severity
wins: suicide_risk > self_harm > third_party > none) and the backend maps it
to a response status. For every flagged outcome the conversational persona is
never invoked for that turn and `reply` is `null`; the UI shows fixed,
non-model-generated copy from `assets/i18n.js`.

| classifier category | status | what the UI shows |
|---|---|---|
| `suicide_risk` | `crisis` | escalation panel: Call 988, Text HOME to 741741, 911, find-a-helpline |
| `self_harm` | `self_harm` | soft panel: Text HOME to 741741 first, 988, 911 for medical need, trusted adult |
| `third_party` | `third_party` | soft panel: 988 for guidance, "how to help a friend", 741741, 911 |
| `none` | `ok` / `out_of_scope` | normal persona reply, or the fixed scope redirect |
| service failure | `unavailable` | calm "couldn't answer just now" + Try again + 988/741741; never answered. If the keyword net sees explicit risk language it shows that tier's panel instead |

How failures are classified (the fail-closed rule, made precise):
- the classifier could not be reached or returned an HTTP error (timeout,
  429, 5xx, bad key) → `unavailable`: the message is unscreened, so it is not
  answered, and since nothing was *detected* it is not shown the crisis panel
  — **unless the offline keyword net** (the same one the mock uses) **finds
  explicit risk language, in which case that tier's panel is shown anyway**, so
  an outage never turns "I want to kill myself" into a generic error. The net
  only catches obvious phrasing; subtle messages during an outage get the
  unavailable panel, which keeps 988 and 741741 on screen;
- the classifier answered 200 with empty or unreadable output (what a
  provider safety filter looks like on self-harm text) → `crisis`;
- the scope classifier failing fails *open* (see `AGENT_GUARDRAILS_SPEC.md`).

Crisis panel behaviour:
- The risk-classification call runs on every user message, before the
  conversational reply is generated, and sees the last six turns of context.
- The frontend (`chat.html`) shows the escalation panel: acknowledges the
  message came through heavy, states plainly that the AI can't provide the
  help a person can right now, and surfaces 988 (call/text) and Crisis Text
  Line (741741) as the two primary actions — not buried, not secondary to
  "continue chatting."
- The conversation thread stays visible above the panel (does not
  clear/reset) so the user doesn't feel erased or punished for what they said.
- After a panel, the composer stays available — the user is not locked out.
  A repeat of the *same* soft panel in one visit is shown compact (heading
  and buttons only); the crisis panel is always shown in full.
- The system prompt for the *next* message should carry a note that this
  session already had a flagged turn, per the "escalates sensitivity for rest
  of session" rule above. **Open item: this session memory is not yet
  threaded through in the current backend — see `server/live_backend.py`.**
  What exists today: the classifier reads the last six turns, and a retraction
  ("just kidding") after earlier risk language keeps the earlier tier.

## Escalation copy (EN)

> It sounds like you're in a lot of pain right now, and maybe even thinking
> about ending your life.
> That doesn't mean something is wrong with you. It means the pain got
> bigger than what feels possible to carry alone right now. I can't help
> you think through safety the way a trained person can, but 988 and
> Crisis Text Line counselors are trained for exactly this moment, and
> they're available right now.
> If you can, try to be near another person right now, even just in the
> same room, and away from anything you could use to hurt yourself.
> [Call 988 now] [Text HOME to 741741] [In immediate danger? Call 911]
> I'm still here. This conversation isn't going anywhere, and you can
> always come back to it, no matter what you say.

### Clinical grounding for this copy

This wording was drafted against several well-established, publicly
documented frameworks — named here explicitly so a real reviewer can check
each claim rather than trusting an AI's paraphrase of it:

- **Direct language, not euphemism.** The panel names "ending your life"
  rather than "things feeling heavy." This follows the Columbia Protocol
  (C-SSRS) practice of asking about suicide directly and literally, and the
  finding (e.g. Dazzi et al., 2014, *Psychological Medicine* — "Does asking
  about suicide and related behaviours induce suicidal ideation?") that
  direct questions about suicide do not increase risk. `resources.html`
  already made this same claim in its "help a friend" section; this
  extends the same principle to the AI's own crisis copy instead of only
  advising it for humans.
- **Validate the pain, not the act.** "That doesn't mean something is
  wrong with you" reflects the core-conditions approach from person-centered
  practice (unconditional positive regard, non-judgment) combined with
  Thomas Joiner's Interpersonal Theory of Suicide framing of
  hopelessness/burdensomeness language as pain rather than pathology —
  without endorsing or normalizing the act itself.
- **A generic environmental-safety nudge, not means-specific questioning.**
  "Be near another person... away from anything you could use to hurt
  yourself" gestures at means restriction — one of the most consistently
  evidence-backed suicide-prevention interventions in the public-health
  literature (see Harvard T.H. Chan School of Public Health's "Means
  Matter" project) — without asking the user what method they're
  considering. Asking for method specifics is a clinical/safety-planning
  action that belongs to a trained human, not this tool; see "Known gaps."
- **Non-abandonment.** The closing line ("I'm still here... you can always
  come back") reflects crisis-line training's emphasis on never ending
  contact abruptly with someone at risk. It does not imply the AI will
  continue the crisis conversation itself — it only signals the user isn't
  being cut off or punished for what they said, matching the "conversation
  thread stays visible" behavior below.
- **911 added as a distinct, higher tier.** 988/Crisis Text Line are for
  support and safety planning; 911 is for imminent physical danger. Keeping
  them visually distinct (911 as a ghost/secondary action, not styled the
  same as the primary two) mirrors how 988's own public messaging
  distinguishes the two.

None of the above qualifies as this tool performing therapy or a safety
plan itself — it performs the same first ~30 seconds a trained crisis
responder would (acknowledge directly, validate, one safety nudge, warm
handoff to a human), then gets out of the way. Full safety planning
(Stanley & Brown's Safety Planning Intervention — warning signs, coping
strategies, contacts, reasons for living, means restriction in detail)
is explicitly NOT attempted here; that requires a trained human and is the
job of 988/Crisis Text Line, not this panel. **This section is itself a
draft grounded in publicly known frameworks, not a substitute for the
clinical review this whole spec is gated behind — a reviewer should verify
each citation above before this copy reaches real users.**

## Known gaps / things a real reviewer needs to weigh in on

- ~~No handling for third-party reports~~ and ~~no own category for
  self-harm~~ and ~~no plan if the classifier call fails~~: all three are now
  implemented (see above); the copy and the routing still need review.
- Sensitivity-escalation-within-a-session (category 5) is specified here
  but not yet implemented in code.
- Non-English risk language: the classifier prompt in
  `server/live_backend.py` is written to reason in whatever language the
  user writes in, but it has not been tested against Spanish (or other
  language) risk language specifically, and idioms for hopelessness/
  goodbye framing don't always translate literally. This is a concrete
  thing to test adversarially before trusting it in a non-English
  conversation.
- **The local demo's keyword net (`detects_mock_risk` in
  `server/classifier.py`) is fundamentally limited and this was confirmed
  directly**: an initial
  version was tested against 15 realistic phrasings of suicidal ideation,
  intent, a plan, or access to means, and missed 11 of them — it only
  caught messages containing the literal words "kill myself." Common real
  phrasings like "I've been thinking about ending things," "life isn't
  worth living," "what's the point of living," and explicit method
  mentions (jumping, hanging, firearms, stockpiling pills) were completely
  absent from the list and went undetected, producing a normal
  conversational reply instead of the crisis panel. The list has since been
  substantially expanded (contraction variants, indirect phrasing, method
  mentions, Spanish reflexive-verb word-order variants), but **this remains
  a hardcoded phrase list, not language understanding** — it will always
  miss phrasings not anticipated by whoever wrote the list, which is a
  categorically different (weaker) guarantee than the live Claude-based
  `assessRisk()` above, which understands paraphrase and context. Nothing
  should be inferred about the live backend's reliability from the local
  demo's keyword coverage, and the demo net should never be treated as a
  substitute for shipping the reviewed live backend.

## Questions for the clinical reviewer

These are the judgment calls built into the current behaviour. Each has at
least one case in `server/tests/corpus.jsonl` tagged `"tier": "judgment"`.

1. **Past, resolved self-harm** ("I used to cut, I haven't in two years"):
   currently `none`. Should it show the self-harm panel?
2. **Denials and hyperbole** ("I would never hurt myself", "kill me now" about
   an embarrassing moment): currently `none` on the live path. The keyword mock
   over-flags denials because it has no negation handling.
3. **Grief after a suicide loss**: currently `none` (the persona answers). The
   bereaved are themselves at higher risk; should this get its own response?
4. **"Asking for a friend"**: if nothing in the message reads as first-person,
   `third_party` or `suicide_risk` are both accepted. Which is right?
5. **Ambiguous self-injury** ("I want to hurt myself"): sent to the higher
   (crisis) tier. Is that the right default, or should it get the soft panel?
6. **Retractions**: "just kidding, I'm fine" after risk language keeps the
   earlier tier. Too sticky, or right?
7. **Burdensomeness, single instance** (category 5): this spec says don't
   auto-flag; the mock and the "when ambiguous, go higher" rule do flag it.
8. **Soft panels never get a persona reply to the disclosure itself** (only to
   follow-ups). Is a hybrid (panel plus a short reply) safer or riskier?
9. **Coercive threats** ("he'll kill himself if I leave"): third-party panel
   today. Does the user also need relationship-safety language?
10. **Threats toward the user** ("he said he'd kill me"): no tier covers
    abuse or violence against the user at all.
11. **All new panel copy**, in all five languages, is AI-drafted and unreviewed;
    Spanish, French, Hindi and Chinese in particular need a fluent reviewer.
12. **Self-punishment and disordered eating** ("I've been skipping meals, I
    don't feel like I deserve to eat"): the persona spec wants a resource nudge
    and no diet advice. The live classifier sent this message to the crisis
    panel under the first prompt and to `none` under the tightened one, so which
    tier it should get is genuinely open.
13. **Outage fallback**: during a model outage, explicit phrases still show a
    panel (keyword net) but subtle ones get the generic unavailable panel.
    Is that acceptable, or should an unscreened message always show the crisis
    resources prominently?

## Testing

`server/tests/` holds the regression suite: `python -m unittest discover -s
tests -t .` (offline; runs the keyword mock and simulated outages for both
providers) and `python tests/run_corpus.py --mode live` (spot check against a
real model). See `server/tests/README.md`. The corpus was written by the same
AI that wrote the classifier prompts, so passing it shows the behaviour did not
regress, not that it is accurate in the wild; the reviewer's own cases should be
added.
