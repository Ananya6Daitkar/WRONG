# WrongGate — One QR, two gates

[Open the public app](https://wronggate-venue-audit.bronzyvine1024.chatgpt.site/) · [Jump to the live rehearsal](https://wronggate-venue-audit.bronzyvine1024.chatgpt.site/#demo)

## Short submission description

A working QR code can still take you to the wrong entrance. When only the morning exam moves, replacing a shared directions link fixes the morning tickets and breaks the afternoon ones. WrongGate lets an organizer rehearse that change before anyone travels.

The agent groups issued tickets by their shared link. It tries a direct route, then looks for a single printed detail that separates the destinations. It replays each decision against the approved assignments. If two identical answers need different gates, it exposes the conflicting tickets and holds that group for review.

Through Produck’s hosted MCP, the agent discovers read-only routes, checks the sample city with Open-Meteo and Wikipedia, then requests a GraphHopper walk when the replay finds wrong turns. Only public place data and illustrative coordinates go into these calls.

In the 100-ticket simulation, a bulk redirect misrouted 30 tickets. WrongGate matched 90 and withheld 10 that lacked approval. Those are replay results assuming accurate answers. Real arrivals have yet to be measured.

## Judge walkthrough

1. Use the public demo above, or run it locally. Use Node.js 22.16 or newer. Run `npm start` in the repository and open [the rehearsal](http://127.0.0.1:4180/#demo). The bundled interface requires no install.
2. With **Morning moves east**, ticket B-021 gets the wrong destination. Choose **Test WrongGate** and **Afternoon**. It now goes north. Switch to **B-001** and **Morning**. It goes east, using exactly the same QR.
3. On the public website, or locally with your own Produck key configured privately in `.env`, choose **Check with Produck**. Expand **Inspect the agent’s decisions** and save the run report below the comparison. Without a key you can inspect the [recorded trace](evidence/produck-live.json) and run the full local simulation.
4. Change one ticket’s gate to reverse B-003. The planner holds the shared link. Open the trace to see which pairs disprove each possible question. Select **One slip is missing** to test the inventory stop.
5. Run `npm test` to verify behavior independently.

## Scope

The proof uses synthetic exam tickets and public sample points. The walking estimate is illustrative. Public maps do not authorize an entrance. The agent cannot edit live links, notify people or approve admission. A separate, optional Notion and GitHub issuer workflow has mock coverage only. The same shared-link test could be evaluated with clinic appointment slips, event passes and campus notices.

[Project repository](https://github.com/Ananya6Daitkar/WRONG)
