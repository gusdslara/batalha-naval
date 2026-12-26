import type { ChoiceId } from '../../game/config/gameplay';
import type { IconName } from '../../ui/icons.svelte';

/** The picture on each card (names in ui/icons.svelte.ts). */
export const CARD_ART: Record<ChoiceId, IconName> = {
  twinBow: 'cardTwinBow',
  hotShot: 'cardHotShot',
  fastReload: 'cardFastReload',
  fullBattery: 'cardFullBattery',
  hull: 'cardHull',
  sails: 'cardSails',
  ram: 'cardRam',
  trailBarrel: 'cardTrailBarrel',
  magnet: 'cardMagnet',
  carpenter: 'cardCarpenter',
  patchUp: 'cardPatchUp',
  bounty: 'cardBounty',
};
