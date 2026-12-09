import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { MaterialIcon } from '../shared/MaterialIcon';

/**
 * Header-anchored popover for Dealer Hand Log and Salon Table Chat.
 */
export function DealerLogDrawer() {
  const room = useGameStore((s) => s.room);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const panel = useGameStore((s) => s.activeHeaderPanel);
  const setPanel = useGameStore((s) => s.setActiveHeaderPanel);
  const { sendChat } = useActions();

  const [draft, setDraft] = useState('');

  if (!room) return null;

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendChat(draft.trim());
    setDraft('');
  };

  return (
    <AnimatePresence>
      {panel !== 'none' && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="fixed top-14 right-3 z-50 w-[340px] max-w-[calc(100vw-1.5rem)] bg-surface-container-lowest/95 backdrop-blur-xl rounded-xl border border-outline-variant/40 shadow-[0_18px_48px_rgba(0,0,0,0.92)] p-3"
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
            <div className="max-h-60 overflow-y-auto space-y-1 text-[11px] font-body-md text-on-surface-variant">
              {room.dealer_log.length === 0 ? (
                <div className="text-outline italic">Waiting for players...</div>
              ) : (
                room.dealer_log.map((entry, idx) => (
                  <div key={idx} className="py-0.5 border-b border-surface-container/60">
                    {entry}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="max-h-48 overflow-y-auto space-y-1.5 text-[11px] font-body-md">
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
  );
}
