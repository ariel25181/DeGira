import type { Request, Response } from 'express';
import type {
  BarOpportunityProposal,
  EventProposal,
  MusicianOpportunity,
  VenueProfile,
} from '../src/types/index.ts';
import {
  acceptProposalVersionTransition,
  counterBarProposalTransition,
  createMusicianOpportunityState,
  publishMusicianOpportunityTransition,
  submitBarProposalTransition,
  type CreateOpportunityInput,
} from '../src/utils/musicianOpportunities.ts';

// Lightweight in-process mutex queue to serialize atomic confirmation checks per slot key
const confirmationLocks = new Map<string, Promise<void>>();

async function withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = confirmationLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  confirmationLocks.set(key, prev.then(() => current));
  try {
    await prev;
    return await fn();
  } finally {
    release();
    if (confirmationLocks.get(key) === current) {
      confirmationLocks.delete(key);
    }
  }
}

export async function handleValidateCreateOpportunity(req: Request, res: Response) {
  const { input, actorMusicianId } = req.body || {};
  if (!input || !actorMusicianId) {
    return res.status(400).json({ ok: false, reason: 'Datos incompletos para crear la oportunidad.' });
  }
  const result = createMusicianOpportunityState({
    input: input as CreateOpportunityInput,
    actorMusicianId: String(actorMusicianId),
  });
  if (!result.ok) {
    return res.status(422).json(result);
  }
  return res.json(result);
}

export async function handleValidatePublishOpportunity(req: Request, res: Response) {
  const { opportunity, actorMusicianId, actorName } = req.body || {};
  if (!opportunity || !actorMusicianId) {
    return res.status(400).json({ ok: false, reason: 'Datos incompletos para publicar.' });
  }
  const result = publishMusicianOpportunityTransition({
    opportunity: opportunity as MusicianOpportunity,
    actorMusicianId: String(actorMusicianId),
    actorName: String(actorName || opportunity.musicianName || 'Músico'),
  });
  if (!result.ok) {
    return res.status(422).json(result);
  }
  return res.json(result);
}

export async function handleValidateSubmitBarProposal(req: Request, res: Response) {
  const {
    opportunity,
    venue,
    barOwnerId,
    barOwnerName,
    ownedVenueIds,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS,
    economicTerms,
    additionalConditions,
    expiresAt,
    note,
    barDecision,
    eventProposals,
  } = req.body || {};

  if (!opportunity || !venue || !barOwnerId) {
    return res.status(400).json({ ok: false, reason: 'Faltan datos obligatorios del local o la oportunidad.' });
  }

  const result = submitBarProposalTransition({
    opportunity: opportunity as MusicianOpportunity,
    venue: venue as VenueProfile,
    barOwnerId: String(barOwnerId),
    barOwnerName: String(barOwnerName || venue.name),
    ownedVenueIds: new Set(Array.isArray(ownedVenueIds) ? ownedVenueIds : [venue.id]),
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS: Number(ticketPriceARS) || 0,
    economicTerms,
    additionalConditions: String(additionalConditions || ''),
    expiresAt,
    note,
    barDecision,
    eventProposals: Array.isArray(eventProposals) ? (eventProposals as EventProposal[]) : [],
  });

  if (!result.ok) {
    return res.status(422).json(result);
  }
  return res.json(result);
}

export async function handleValidateCounterProposal(req: Request, res: Response) {
  const {
    opportunity,
    proposal,
    actor,
    actorId,
    actorName,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS,
    economicTerms,
    additionalConditions,
    expiresAt,
    note,
    eventProposals,
  } = req.body || {};

  if (!opportunity || !proposal || !actor || !actorId) {
    return res.status(400).json({ ok: false, reason: 'Datos incompletos para contraofertar.' });
  }

  const result = counterBarProposalTransition({
    opportunity: opportunity as MusicianOpportunity,
    proposal: proposal as BarOpportunityProposal,
    actor,
    actorId: String(actorId),
    actorName: String(actorName || actorId),
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS: Number(ticketPriceARS) || 0,
    economicTerms,
    additionalConditions: String(additionalConditions || ''),
    expiresAt,
    note: String(note || ''),
    eventProposals: Array.isArray(eventProposals) ? (eventProposals as EventProposal[]) : [],
  });

  if (!result.ok) {
    return res.status(422).json(result);
  }
  return res.json(result);
}

export async function handleConfirmBilateralProposal(req: Request, res: Response) {
  const {
    opportunity,
    proposal,
    allProposalsForOpportunity,
    actor,
    actorId,
    actorName,
    targetVersion,
    venue,
    eventProposals,
  } = req.body || {};

  if (!opportunity || !proposal || !actor || !actorId || !venue) {
    return res.status(400).json({ ok: false, reason: 'Datos incompletos para confirmar el acuerdo.' });
  }

  const lockKey = `${venue.id}::${proposal.proposedDate}`;
  const result = await withLock(lockKey, () =>
    acceptProposalVersionTransition({
      opportunity: opportunity as MusicianOpportunity,
      proposal: proposal as BarOpportunityProposal,
      allProposalsForOpportunity: Array.isArray(allProposalsForOpportunity)
        ? (allProposalsForOpportunity as BarOpportunityProposal[])
        : [proposal as BarOpportunityProposal],
      actor,
      actorId: String(actorId),
      actorName: String(actorName || actorId),
      targetVersion: Number(targetVersion),
      venue: venue as VenueProfile,
      eventProposals: Array.isArray(eventProposals) ? (eventProposals as EventProposal[]) : [],
    })
  );

  if (!result.ok) {
    return res.status(409).json(result);
  }
  return res.json(result);
}
