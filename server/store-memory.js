function createMemoryStore() {
  const users = new Map();
  const usernames = new Map();
  const sessions = new Map();
  const games = [];
  const gamePlayers = [];
  let gameId = 0;

  function publicUser(user) {
    if (!user) return null;
    return { ...user };
  }

  return {
    driver: "memory",

    async init() {},

    async createUser(user) {
      if (usernames.has(user.username)) {
        const error = new Error("用户名已被占用");
        error.code = "USERNAME_TAKEN";
        throw error;
      }
      const stored = { createdAt: new Date().toISOString(), ...user };
      users.set(user.id, stored);
      usernames.set(user.username, user.id);
      return publicUser(stored);
    },

    async findUserByUsername(username) {
      const id = usernames.get(username);
      return id ? publicUser(users.get(id)) : null;
    },

    async findUserById(id) {
      return publicUser(users.get(id));
    },

    async updateDisplayName(userId, displayName) {
      const user = users.get(userId);
      if (!user) return null;
      user.displayName = displayName;
      return publicUser(user);
    },

    async createSession(session) {
      sessions.set(session.tokenHash, { ...session });
    },

    async findSession(tokenHash) {
      const session = sessions.get(tokenHash);
      if (!session || new Date(session.expiresAt).getTime() <= Date.now()) return null;
      return { user: publicUser(users.get(session.userId)), expiresAt: session.expiresAt };
    },

    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },

    async deleteExpiredSessions() {
      const now = Date.now();
      for (const [token, session] of sessions) {
        if (new Date(session.expiresAt).getTime() <= now) sessions.delete(token);
      }
    },

    async saveGame(game) {
      gameId += 1;
      const endedAt = new Date().toISOString();
      games.push({
        id: gameId,
        roomCode: game.roomCode,
        playerCount: game.playerCount,
        winner: game.winner,
        civilianWord: game.civilianWord,
        undercoverWord: game.undercoverWord,
        endedAt
      });
      for (const player of game.players) {
        gamePlayers.push({ gameId, ...player });
      }
      return gameId;
    },

    async getStats(userId) {
      const rows = gamePlayers.filter((player) => player.userId === userId);
      return {
        games: rows.length,
        wins: rows.filter((player) => player.won).length,
        civilianGames: rows.filter((player) => player.role === "civilian").length,
        civilianWins: rows.filter((player) => player.role === "civilian" && player.won).length,
        undercoverGames: rows.filter((player) => player.role === "undercover").length,
        undercoverWins: rows.filter((player) => player.role === "undercover" && player.won).length
      };
    },

    async getHistory(userId, limit) {
      return gamePlayers
        .filter((player) => player.userId === userId)
        .map((player) => {
          const game = games.find((item) => item.id === player.gameId);
          return {
            endedAt: game.endedAt,
            roomCode: game.roomCode,
            playerCount: game.playerCount,
            winner: game.winner,
            civilianWord: game.civilianWord,
            undercoverWord: game.undercoverWord,
            role: player.role,
            word: player.word,
            won: player.won,
            eliminatedRound: player.eliminatedRound
          };
        })
        .sort((a, b) => String(b.endedAt).localeCompare(String(a.endedAt)))
        .slice(0, limit);
    },

    async health() {
      return true;
    },

    async close() {}
  };
}

module.exports = { createMemoryStore };
