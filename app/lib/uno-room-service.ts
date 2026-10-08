export type UnoOnlineColor = "blue" | "green" | "yellow" | "red";
export type UnoOnlineCardType = "pinyin" | "skip" | "reverse" | "draw2" | "wild" | "wild4";

export type UnoOnlineCard = {
  id: string;
  type: UnoOnlineCardType;
  tone?: 1 | 2 | 3 | 4;
  color?: UnoOnlineColor;
  baseSyllable?: string;
  pinyin?: string;
};

export type UnoRoomSnapshot = {
  room: {
    id: string;
    code: string;
    status: "waiting" | "playing" | "finished" | "expired";
    max_players: number;
    expires_at: string;
    public_state: {
      current_player_id?: string;
      current_color?: UnoOnlineColor;
      direction?: 1 | -1;
      top_card?: UnoOnlineCard;
      winner_id?: string | null;
      version?: number;
    };
  };
  players: Array<{
    id: string;
    display_name: string;
    seat: number;
    is_host: boolean;
    is_connected: boolean;
    hand_count: number;
  }>;
  self: { player_id: string; hand: UnoOnlineCard[] };
  session_token?: string;
};

export type UnoRoomAction =
  | { action: "create"; displayName: string; maxPlayers: number; difficulty: "beginner" | "intermediate" | "advanced" }
  | { action: "join"; roomCode: string; displayName: string }
  | { action: "view"; sessionToken: string }
  | { action: "start"; sessionToken: string }
  | { action: "draw"; sessionToken: string; version?: number }
  | { action: "play"; sessionToken: string; cardId: string; color?: UnoOnlineColor; version?: number }
  | { action: "leave"; sessionToken: string };

export class UnoRoomService {
  constructor(private readonly endpoint: string, private readonly publishableKey: string) {}

  async request(action: UnoRoomAction): Promise<UnoRoomSnapshot> {
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: this.publishableKey,
        Authorization: `Bearer ${this.publishableKey}`,
      },
      body: JSON.stringify(action),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "UNO room request failed");
    return payload as UnoRoomSnapshot;
  }

  createRoom(displayName: string, maxPlayers: number, difficulty: "beginner" | "intermediate" | "advanced") {
    return this.request({ action: "create", displayName, maxPlayers, difficulty });
  }

  joinRoom(roomCode: string, displayName: string) {
    return this.request({ action: "join", roomCode, displayName });
  }

  viewRoom(sessionToken: string) { return this.request({ action: "view", sessionToken }); }
  startGame(sessionToken: string) { return this.request({ action: "start", sessionToken }); }
  drawCard(sessionToken: string, version?: number) { return this.request({ action: "draw", sessionToken, version }); }
  playCard(sessionToken: string, cardId: string, color?: UnoOnlineColor, version?: number) { return this.request({ action: "play", sessionToken, cardId, color, version }); }
  leaveRoom(sessionToken: string) { return this.request({ action: "leave", sessionToken }); }
}
