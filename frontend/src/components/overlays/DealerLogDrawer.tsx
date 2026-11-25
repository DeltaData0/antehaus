import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { MaterialIcon } from '../shared/MaterialIcon';

export function DealerLogDrawer() {
  const room = useGameStore((s) => s.room);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const { sendChat } = useActions();

  const [panel, setPanel] = useState<'none' | 'history' | 'chat'>('none');
  const [draft, setDraft] = useState('');

  if (!room) return null;

  const latestLog = room.dealer_log[room.dealer_log.length - 1] ?? 'Waiting for players...';

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendChat(draft.trim());
    setDraft('');
  };

  return (
    <div className="fixed bottom-2 md:bottom-3 left-2 md:left-4 z-30 md:z-40 flex flex-col items-start gap-2">
      <AnimatePresence>
        {panel !== 'none' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="w-[340px] max-w-[calc(100vw-3rem)] bg-surface-container-lowest/95 backdrop-blur-xl rounded-xl border border-outline-variant/40 shadow-2xl p-3"
          >
            <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-outline-variant/30">
              <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
                {panel === 'history' ? 'Dealer Hand Log' : 'Salon Table Chat'}
              </span>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-outline hover:text-on-surface"
              >
                <MaterialIcon name="close" className="text-[16px]" />
              </button>
            </div>

            {panel === 'history' ? (
              <div className="max-h-48 overflow-y-auto space-y-1 text-[11px] font-body-md text-on-surface-variant">
                {room.dealer_log.map((entry, idx) => (
                  <div key={idx} className="py-0.5 border-b border-surface-container/60">
                    {entry}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="max-h-40 overflow-y-auto space-y-1.5 text-[11px] font-body-md">
                  {chatMessages.length === 0 && (
                    <div className="text-outline italic">No messages yet.</div>
                  )}
                  {chatMessages.map((msg, i) => (
                    <div key={i}>
                      <span className="text-primary font-semibold">{msg.display_name}: </span>
                      <span className="text-on-surface">{msg.text}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={submitChat} className="flex items-center gap-1.5">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Send message..."
                    className="flex-1 bg-surface-container px-2.5 py-1.5 rounded-lg text-xs text-on-surface border border-outline-variant/30 focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-primary-container text-on-primary font-label-action text-[11px] font-bold"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-space-sm">
        <div className="flex items-center gap-space-sm bg-surface-container-lowest/90 backdrop-blur-md px-space-sm py-1.5 md:py-2 rounded-lg shadow-lg max-w-[200px] md:max-w-[320px] border border-outline-variant/25">
          <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="font-label-fine text-[9px] uppercase tracking-wider text-outline">
              Dealer Hand Log
            </span>
            <p className="font-body-md text-[11px] text-on-surface truncate">{latestLog}</p>
          </div>
          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'history' ? 'none' : 'history'))}
            className="ml-auto text-outline hover:text-on-surface transition-colors p-1"
            title="Open Session History"
          >
            <MaterialIcon name="history" className="text-[18px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPanel((p) => (p === 'chat' ? 'none' : 'chat'))}
          className="w-9 h-9 rounded-lg bg-surface-container-lowest/90 hover:bg-surface-container-low flex items-center justify-center text-outline hover:text-primary transition-colors shadow-lg border border-outline-variant/25"
          title="Table Chat"
        >
          <MaterialIcon name="chat_bubble" className="text-[18px]" />
        </button>
      </div>
    </div>
  );
}

