import type { GameEvent, GameSnapshot } from '../game/game';

/** How long (s) a blow's red flash at the edges of the screen takes to fade. */
const FLASH_SECONDS = 0.6;

/** Damage on screen: the edges flash red at each blow, and pulse red while the Player is Drowning. */
export function createDamageScreen(edges: HTMLElement) {
  let drowning = false;
  return {
    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type !== 'player-damaged' || event.cause === 'drowning') continue;
        edges.style.transition = 'none';
        edges.style.opacity = '1';
        void edges.offsetWidth; // so the fade below starts from the flash
        edges.style.transition = `opacity ${FLASH_SECONDS}s ease-out`;
        edges.style.opacity = '0';
      }
    },
    update({ player }: GameSnapshot) {
      const now = player.movement === 'drowning' && !player.dead;
      if (now !== drowning) {
        drowning = now;
        edges.classList.toggle('drowning', now);
      }
    },
  };
}
