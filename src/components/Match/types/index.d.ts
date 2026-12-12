export type MatchInfoDataType = {
  home_team_short_name?: string
  away_team_short_name?: string
  format: string
  home_team_id: number
  away_team_id: number
  name: string
  location?: string
  phone?: string
  latitude?: number
  longitude?: number
  logo?: string
  match_id: number
  date: string
  original_date?: string
  /** >0 for cup / tournament fixtures (no division). */
  tournament_id?: number
  /** True for user-created friendly matches. */
  is_friendly?: boolean | null
  division_name?: string | null
  /** Cup bracket round (1-based) when tournament_id > 0. */
  round?: number | null
  /** Stage label e.g. "Gold Cup" from tournament_stages. */
  stage_label?: string | null
  stage_key?: string | null
  /** Cup game type label from game_types (e.g. "8-Ball"). */
  game_type_label?: string | null
  home_confirmed: number
  away_confirmed: number
  /** Present only while the scoresheet is in progress. */
  live_home_score?: number
  live_away_score?: number
  /** True after finalize — show scores without the LIVE label. */
  live_score_final?: boolean
  team_role_id: number
  player_team_id: number
  home_logo?: string
  away_logo?: string
  homeStats?: {
    rank?: number
    won?: number
    lost?: number
    tied?: number
  }
  awayStats?: {
    rank?: number
    won?: number
    lost?: number
    tied?: number
  }
  postponed_proposal?:
    | string
    | {
        matchId?: number
        proposedData?: {
          isHome: boolean
          newDate: string | null
          teamId: number
          timestamp: string
          userId: number
        }
        isHome?: boolean
        newDate?: string | null
        teamId?: number
        timestamp?: string
        userId?: number
      }
    | null
  initialFrames?: FrameType[]
}

export interface MatchInfoType {
  matchInfo: MatchInfoDataType
}

export type FrameType = {
  frameNumber: number
  section: number
  mfpp: number
  winner: number
  homePlayerIds: number[]
  awayPlayerIds: number[]
  homeScore: number
  awayScore: number
  type?: string
  /** Players required per side from frame_types.no_players */
  noPlayers?: number
  /** Match-score weight for this row. Default 1. */
  valuePerLeg?: number
  frameIdx?: number
  frameIndex?: number
  goldenBreak?: boolean
}

export interface FrameProps {
  item: FrameType
  index: number
  refreshing: boolean
}
