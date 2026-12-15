// Process-lifetime totals and a bounded list of recently completed games.
export function createCommunity(io) {
  const totals = { games: 0, players: 0, answers: 0 }
  const recent = []

  function snapshot() {
    return {
      ...totals,
      leaders: recent
        .flat()
        .sort((a, b) => b.score - a.score)
        .slice(0, 3),
    }
  }

  return {
    send(socket) {
      socket.emit('community', snapshot())
    },
    record(metric, leaders) {
      totals[metric]++
      if (leaders) {
        recent.unshift(leaders)
        if (recent.length > 12) recent.pop()
      }
      io.emit('community', snapshot())
    },
  }
}
