import { useGameStore } from '../../store/useGameStore';

export function ShowdownBanner() {
  const room = useGameStore((s) => s.room);
  const showdown = room?.hand?.showdown_result;

  if (!room || !showdown || room.status === 'playing') return null;
  if (room.status === 'rabbit_vote') return null;

  const byId = new Map(room.players.map((p) => [p.player_id, p]));

  return (
    <div className="relative z-20 mb-2 bg-surface-container-lowest/90 backdrop-blur-md border border-primary/40 rounded-2xl md:rounded-full px-3 md:px-4 py-1 shadow-xl max-w-[90%] md:max-w-[85%]">
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
        {showdown.pot_results.map((pr) => (
          <div key={pr.pot_index} className="flex items-center gap-2">
            <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
              {pr.name} (${pr.amount.toLocaleString()}):
            </span>
            {pr.board_winners && pr.board_descs ? (
              <span className="text-on-surface font-label-action">
                {pr.board_winners.map((ws, bi) => (
                  <span key={bi}>
                    {bi > 0 ? ' • ' : ''}
                    <strong className={bi === 0 ? 'text-primary' : bi === 1 ? 'text-secondary' : 'text-primary-fixed'}>
                      B{bi + 1}: {ws.map((id) => byId.get(id)?.display_name ?? id).join(', ')}
                    </strong>{' '}
                    ({pr.board_descs?.[bi]})
                  </span>
                ))}
              </span>
            ) : pr.tp_winners && pr.he_winners ? (
              <span className="text-on-surface font-label-action">
                <strong className="text-primary">
                  {showdown.mode === 'five55'
                    ? '555'
                    : showdown.mode === 'seven77'
                      ? '777'
                      : showdown.mode === 'nine99'
                        ? '999'
                        : 'TP'}
                  : {pr.tp_winners.map((id) => byId.get(id)?.display_name ?? id).join(', ')}
                </strong>{' '}
                ({pr.tp_desc}) •{' '}
                <strong className="text-secondary">
                  HE: {pr.he_winners.map((id) => byId.get(id)?.display_name ?? id).join(', ')}
                </strong>{' '}
                ({pr.he_desc})
              </span>
            ) : (
              <span className="text-primary font-label-action font-bold">
                {pr.winners.map((id) => byId.get(id)?.display_name ?? id).join(', ')} (
                {pr.winning_desc})
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

