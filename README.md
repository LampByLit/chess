# Court Chess Reign

A chess court. You are the sovereign and you move the pieces. Eight officers keep lives, Elo, mood, and a house. Pawns stay a retinue until one is raised. Every battle is a war at a climbing Elo, calculated only by Stockfish over UCI. The chronicle is written from what the simulation already did.

Checkmate ends the reign. You may resign three times. A resignation opens a protectorate: tribute, a hostage, or a bond. From the eighth battle the attacker stays at 3000 or above.

When an office must be filled, the new officer comes from the pawnship, and the chronicle says so. A new pawn takes that file. After a win you promote someone: a living officer gains a life, or a pawn is named heir.

## The Hand

Every two moves you may name one officer the Hand and hold one discourse. You can keep at most one. The talk is at most eight messages and 512 words from the model. Orders you speak in that talk are carried by the Hand into the court:

- swear or break the feud’s oath
- snub, accuse, or favor an officer
- private counsel, which costs standing and lets a cowed voice speak
- exile, recall, or send someone abroad
- notice a pawn, or name an heir from the pawnship

The model only speaks. It does not choose moves, deaths, or treaties. Put `DEEPSEEK_API_KEY` on the server. Without it the Hand still carries orders and simply has no spoken reply.

## Railway

Connect this repository. Railway builds the Dockerfile, which downloads the Stockfish 19 Linux binary and serves the site and `/api` on one port. Leave `STOCKFISH_PATH` unset.

Set `DEEPSEEK_API_KEY` in the service variables if you want the Hand to speak. The rest of the court runs without it.

## Local

```powershell
npm install
npm test
npm run dev
```

Dev listens on port 8080. It uses `stockfish/stockfish/stockfish-windows-x86-64-universal.exe` when that file is present, or `STOCKFISH_PATH`. The page still opens if neither is there; the engine routes answer 503.
