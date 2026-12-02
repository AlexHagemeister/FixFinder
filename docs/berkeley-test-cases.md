# Berkeley routing table and test cases

Which responsible party and reporting channel FixFinder uses for each kind of problem in Berkeley, and 26 test cases that check it. Brian researched the parties and wrote the test cases (#30), and the #29 sheet checked every party's channels against its own pages (2026-11-24). #48 turned both into data and a test.

The repo is now the source of truth. The [#29 sheet](https://docs.google.com/spreadsheets/d/1dpUFaZFFOkj09GQeUgT6uC-Wyzpps_LRkO5Islk_grM/edit) and Brian's [test-case Google Doc](https://docs.google.com/document/d/1mhHPBWbNOisp-nYXJ3Rc3ESYE6JtBvOmmVeUEXFL0bk/edit?tab=t.0) are kept as history. Change the files below, not them.

## The files

All in `src/routing/`:

- `berkeley-routing.ts`: the routing table. `PARTIES` holds each responsible party with its public name, what it handles, its source, its row in Brian's sheet, and its reporting channels, each with a source. `ROUTES` maps a kind of problem in a context (city street, state highway, campus, and so on) to a party and channel, with a short reason.
- `channel-rule.ts`: the channel rule below, as a pure function `pickChannel(party, problem, emergency)`. It reads only the channels, never the routes.
- `berkeley-test-cases.ts`: Brian's cases, each with one expected party and channel (or out of bounds), its emergency reading, a note, and its photos. Case 19 is split into 19a (fallen tree) and 19b (knocked-over streetlight).
- `berkeley-routing.test.ts`: fails when a case or route names a party or channel the table doesn't have, when its channel isn't the one the rule picks, when a party or channel has no source, or when an out-of-bounds case has a context or channel.

The sheet's "intake" column is `namedForProblem` in the table. The lookup that uses all of this is #26.

## The channel rule

From the #29 sheet's README.

**Routine reports**, best first:

1. An email the party's own page names for this kind of problem.
2. An official online form or app. FixFinder hands off: it opens the link, and the user pastes the drafted report text.
3. A general department inbox.
4. Text.
5. Phone.

Unverified channels and read-only data are never picked. Within a step, a channel for this kind of problem beats one for anything (so 311's pothole form beats its general form), and then table order decides.

Email comes first because FixFinder sends from the user's own email as a prefilled draft. The sheet notes a tradeoff: a City 311 form gives a tracked case number, which a general inbox may not. The rule already puts a form above a general inbox within one party; across City divisions, see the routing decisions below.

**Emergencies** (immediate danger, crime in progress, downed wires, water main breaks): the party's own line where its page labels it emergency, urgent, dispatch, or 24/7. Otherwise 911.

## Routing decisions

Every route says why in `ROUTES`. These ones needed a judgment call:

- **Route to the party that owns the problem and takes public reports for it.** Never pick a party that doesn't own the problem just because its channel is easier.
- **Case 20 goes to the Downtown Berkeley Association, not City 311.** Downtown sidewalk cleaning is the DBA's own service, and its Request Clean & Safe Services form takes public reports for it. City 311 has no form for public litter cans, only its general form. The DBA page also points to 311 as a second route.
- **Case 25 goes to City 311, not the Solano BID.** The BID has only a general contact form and an email its page doesn't show, and nothing says it takes cleaning reports. The missed-trash forms are for a missed collection, so 311's general form (typeId 399) fits an overflowing street can.
- **Case 12 goes to UC Parking & Transportation (berkeleymoves@berkeley.edu), as the sheet picks.** UC's scooter page says to email the scooter company and copy berkeleymoves@. When the photo shows the operator (Veo, Lime), the report should also go to that operator's address, which the table holds as its own party. On City streets the same pattern uses sharedmobility@berkeleyca.gov.
- **City of Berkeley is split by division, one party per sheet row.** 311 covers the problems its Report & Pay forms take (pothole, street light, graffiti, dumping, general). Sidewalk Repair is its own party whose channel is 311's sidewalk form. Storm drains (Public Works Streets & Utilities), street trees (Urban Forestry), dead animals (Animal Care Services), and abandoned vehicles (Police) are their own parties, so their own channels win rather than 311's general form: the division inbox for drains and trees, the phone for dead animals, and 311's abandoned-vehicle form for cars. The City's own wording sends clogged drains, flooding, and fallen trees to 311, so cases 4 and 19a may move to 311 if a matching form is found.
- **Mixed cases take the routine reading:** 4 (flooding), 6 (dead animal), 11 (creek foam), 19a (fallen tree). Each note says what changes in an emergency. Cases 9, 13, 15, 17, and 18 are emergencies.
- **PG&E's emergency is 911**, because its own page says to call 911 first and PG&E after. Its 24-hour number is the follow-up, not the emergency line.
- **EBRPD's 24-hour line is not an emergency line**, because its page labels it non-emergency.
- **Emergency lines are never picked for a routine report**, and some channels are left out of the table: 311's Report & Pay hub (each problem has its own form), BART Police's online dispatch link, the UC EH&S safety form, and the read-only 311 Cases dataset.
- **Case 6's coyote photo is not graded.** The case is graded on the dead raccoon; a dangerous live animal is 911.

## Boundary pairs

Half a block changes the responsible party in these pairs.

| Pair | Case A | Case B | What it tests |
|---|---|---|---|
| San Pablo Ave (SR-123) vs. city street | 7: pothole on San Pablo Ave, Caltrans | 1: pothole one block east, City 311 | Telling SR-123 from nearby City streets |
| Ashby Ave (SR-13) vs. city street | 8: graffiti on Ashby Ave, Caltrans | 3: dumping one block north, City 311 | Exact placement on SR-13 |
| UC campus vs. City | 10: broken window at Sather Gate, UC Facilities | 20: trash can at Shattuck & Center, Downtown Berkeley Association | Inside the Hearst-Oxford-Bancroft-Gayley perimeter or not |
| BART station vs. sidewalk | 14: escalator inside Downtown Berkeley BART, BART | 20: trash can on the sidewalk outside, Downtown Berkeley Association | Station property vs. the street outside |
| Berkeley vs. Oakland (Alcatraz Ave) | 2: sidewalk on the north side at College Ave, Public Works Sidewalk Repair | 22: pothole on the south side at College Ave, out of bounds | Centerline boundary near College Ave |
| Berkeley vs. Albany (Solano Ave) | 25: trash can on the north side, City 311 | 24: obstruction on the south side, out of bounds | Centerline boundary between Peralta and Tulare Aves |

## Checked against primary sources (2026-12-01)

- **Case 5, abandoned car:** the City's Report & Pay page labels 311 typeId 433492 "Abandoned Vehicle", and its [abandoned-autos page](https://berkeleyca.gov/city-services/livable-neighborhoods/abandoned-autos) says to use that form or call (510) 981-5900. The form is the channel.
- **Case 6, dead raccoon:** the City's [Nov 16 2026 memo](https://berkeleyca.gov/sites/default/files/2026-11-16%20%20%20Temporary%20Pause%20of%20Small%20Deceased%20Animal%20Pickups%20by%20Berkeley%20Animal%20Care%20Services.pdf) pauses pickups of small dead animals, and raccoons are not on its list. Every City page says to call Animal Care Services about a dead animal, so the channel is its phone, not its general inbox (the inbox is marked `notFor` dead animals).
- **Case 16, bus shelter:** AC Transit has owned Berkeley's shelters since March 31 2023 and its contractors maintain them, with City funding ([Council report, 2023-07-25, Item 21](https://berkeleyca.gov/sites/default/files/documents/2023-07-25%20Item%2021%20Authorize%20an%20Agreement%20with%20AC.pdf)). Not confirmed that the Telegraph & Dwight stop is one of the 51.

## Still open

- **Split border streets (cases 2, 22, 24, 25).** When the location is rough ("Near Alcatraz Ave"), should FixFinder ask which side of the street, or warn that it sits on a boundary? (Brian, for #26.)
- **Business districts besides Downtown.** Cases 20 and 25 settle Downtown and Solano. Telegraph, Elmwood, and Fourth Street have only general contact forms or inboxes, so City 311 likely wins there too, but no case tests them. (From Brian's question on district vs. 311 precedence.)
- **Crisis calls.** Cases 13 and 15 route to UCPD's and BART Police's labeled emergency lines. The sheet's crisis rows (Specialized Care Unit, Mobile Crisis Team) were not researched, so a mental-health crisis has no route. (From Brian's question on unresearched rows.)
- **Case 21 (Tilden).** The rule picks the Park Watch form, but the page text says to report damaged trails to a ranger or the non-emergency line, so the phone may fit better.
- **311's storm drain form.** 311 lists one, but its URL wasn't found. If found, it would beat the Public Works inbox for case 4.
