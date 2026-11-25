export const cardDealVariants = {
  initial: (idx: number) => ({
    opacity: 0,
    y: -48,
    scale: 0.72,
    rotate: -6 + idx * 2,
  }),
  animate: (idx: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    rotate: 0,
    transition: {
      type: 'spring' as const,
      stiffness: 300,
      damping: 25,
      delay: idx * 0.06,
    },
  }),
};

export const cardFlipVariants = {
  initial: { rotateY: 180, scale: 0.9, opacity: 0.4 },
  animate: (idx: number) => ({
    rotateY: 0,
    scale: 1,
    opacity: 1,
    transition: {
      duration: 0.45,
      delay: idx * 0.12,
      ease: [0.4, 0, 0.2, 1] as const,
    },
  }),
};

export const chipMoveVariants = {
  initial: { scale: 0.6, opacity: 0, y: 12 },
  animate: {
    scale: 1,
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 280, damping: 20 },
  },
  exit: {
    scale: 0.5,
    opacity: 0,
    y: -16,
    transition: { duration: 0.25 },
  },
};

export const drawerSlideVariants = {
  initial: { x: '100%' },
  animate: {
    x: 0,
    transition: { type: 'spring' as const, damping: 28, stiffness: 290 },
  },
  exit: {
    x: '100%',
    transition: { duration: 0.22, ease: 'easeIn' as const },
  },
};

export const overlayFadeVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.25 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

