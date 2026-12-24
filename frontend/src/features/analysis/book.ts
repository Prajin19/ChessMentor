import { Chess } from 'chess.js'

/** Well-known ways to start a game, far enough to tell them apart. */
const lines = `
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+
e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5
e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3 d5
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3
e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3
e4 e5 Nc3 Nf6 f4 d5
e4 e5 Bc4 Nf6 d3 c6
e4 e5 f4 exf4 Nf3 g5
e4 e5 f4 Bc5 Nf3 d6
e4 e5 d4 exd4 c3 dxc3
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6
e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 Bg7 Be3 Nf6
e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3
e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6
e4 c5 c3 Nf6 e5 Nd5 d4 cxd4
e4 c5 c3 d5 exd5 Qxd5 d4 Nf6
e4 c5 d4 cxd4 c3 dxc3 Nxc3
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7
e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6
e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5
e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6
e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5
e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 Nc6
e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6
e4 d5 exd5 Nf6 d4 Nxd5
e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O
e4 g6 d4 Bg7 Nc3 d6
e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7
d4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4
d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5
d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6
d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6
d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg3 O-O
d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3
d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7
d4 Nf6 c4 e6 Nf3 Bb4+ Bd2
d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6
d4 Nf6 c4 c5 d5 b5 cxb5 a6
d4 Nf6 Bf4 g6 Nf3 Bg7 e3 d6
d4 Nf6 Bg5 Ne4 Bf4 d5
d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O
d4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O
c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5
c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6
c4 Nf6 Nc3 e6 e4 d5
c4 e6 Nf3 d5 g3 Nf6 Bg2 Be7
Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O
Nf3 d5 c4 e6 g3 Nf6
Nf3 Nf6 c4 g6 Nc3 Bg7
b3 e5 Bb2 Nc6 e3 Nf6
f4 d5 Nf3 Nf6 e3 g6
`

/** Pieces, side to move and castling, so another order of moves still counts. */
const keyOf = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

let known: Set<string> | undefined

/** True if the position belongs to a well-known opening. */
export function inBook(fen: string): boolean {
  if (!known) {
    known = new Set()
    for (const line of lines.trim().split('\n')) {
      const chess = new Chess()
      for (const san of line.split(' ')) known.add(keyOf(chess.move(san).after))
    }
  }
  return known.has(keyOf(fen))
}
