const fs = require("node:fs");
const path = require("node:path");

const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    passwordHash: row.passwordHash,
    createdAt: row.createdAt
  };
}

function createPostgresStore(pool) {
  return {
    driver: "postgres",

    async init() {
      await pool.query(schemaSql);
      await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");
    },

    async createUser(user) {
      try {
        const result = await pool.query(
          `INSERT INTO users (id, username, display_name, password_hash)
           VALUES ($1, $2, $3, $4)
           RETURNING id, username, display_name AS "displayName",
                     password_hash AS "passwordHash", created_at AS "createdAt"`,
          [user.id, user.username, user.displayName, user.passwordHash]
        );
        return mapUser(result.rows[0]);
      } catch (error) {
        if (error.code === "23505") {
          const duplicate = new Error("用户名已被占用");
          duplicate.code = "USERNAME_TAKEN";
          throw duplicate;
        }
        throw error;
      }
    },

    async findUserByUsername(username) {
      const result = await pool.query(
        `SELECT id, username, display_name AS "displayName",
                password_hash AS "passwordHash", created_at AS "createdAt"
         FROM users WHERE username = $1`,
        [username]
      );
      return mapUser(result.rows[0]);
    },

    async findUserById(id) {
      const result = await pool.query(
        `SELECT id, username, display_name AS "displayName",
                password_hash AS "passwordHash", created_at AS "createdAt"
         FROM users WHERE id = $1`,
        [id]
      );
      return mapUser(result.rows[0]);
    },

    async updateDisplayName(userId, displayName) {
      const result = await pool.query(
        `UPDATE users SET display_name = $2 WHERE id = $1
         RETURNING id, username, display_name AS "displayName", created_at AS "createdAt"`,
        [userId, displayName]
      );
      return mapUser(result.rows[0]);
    },

    async createSession(session) {
      await pool.query(
        `INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, $3)`,
        [session.tokenHash, session.userId, session.expiresAt]
      );
    },

    async findSession(tokenHash) {
      const result = await pool.query(
        `SELECT u.id, u.username, u.display_name AS "displayName",
                u.password_hash AS "passwordHash", u.created_at AS "createdAt",
                s.expires_at AS "expiresAt"
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
        [tokenHash]
      );
      if (!result.rows[0]) return null;
      return { user: mapUser(result.rows[0]), expiresAt: result.rows[0].expiresAt };
    },

    async deleteSession(tokenHash) {
      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    },

    async deleteExpiredSessions() {
      await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");
    },

    async saveGame(game) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await client.query(
          `INSERT INTO games (room_code, player_count, winner, civilian_word, undercover_word)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [game.roomCode, game.playerCount, game.winner, game.civilianWord, game.undercoverWord]
        );
        const gameId = result.rows[0].id;
        for (const player of game.players) {
          await client.query(
            `INSERT INTO game_players
             (game_id, seat_no, user_id, guest_name, role, word, won, eliminated_round)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [gameId, player.seatNo, player.userId, player.guestName, player.role,
              player.word, player.won, player.eliminatedRound]
          );
        }
        await client.query("COMMIT");
        return gameId;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },

    async getStats(userId) {
      const result = await pool.query(
        `SELECT COUNT(*)::int AS games,
                COALESCE(SUM(CASE WHEN won THEN 1 ELSE 0 END), 0)::int AS wins,
                COALESCE(SUM(CASE WHEN role = 'civilian' THEN 1 ELSE 0 END), 0)::int AS "civilianGames",
                COALESCE(SUM(CASE WHEN role = 'civilian' AND won THEN 1 ELSE 0 END), 0)::int AS "civilianWins",
                COALESCE(SUM(CASE WHEN role = 'undercover' THEN 1 ELSE 0 END), 0)::int AS "undercoverGames",
                COALESCE(SUM(CASE WHEN role = 'undercover' AND won THEN 1 ELSE 0 END), 0)::int AS "undercoverWins"
         FROM game_players WHERE user_id = $1`,
        [userId]
      );
      return result.rows[0];
    },

    async getHistory(userId, limit) {
      const result = await pool.query(
        `SELECT g.ended_at AS "endedAt", g.room_code AS "roomCode",
                g.player_count AS "playerCount", g.winner,
                g.civilian_word AS "civilianWord", g.undercover_word AS "undercoverWord",
                gp.role, gp.word, gp.won, gp.eliminated_round AS "eliminatedRound"
         FROM game_players gp JOIN games g ON g.id = gp.game_id
         WHERE gp.user_id = $1
         ORDER BY g.ended_at DESC LIMIT $2`,
        [userId, limit]
      );
      return result.rows;
    },

    async health() {
      await pool.query("SELECT 1");
      return true;
    },

    async close() {
      await pool.end();
    }
  };
}

module.exports = { createPostgresStore };
