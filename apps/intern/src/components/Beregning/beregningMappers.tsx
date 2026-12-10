import type {
	LivsvarigOffentligAFP,
	SimuleringAfpPrivat,
	SimuleringMaanedligAlderspensjon,
	TidsbegrensetOffentligAFP,
} from '@pensjonskalkulator-frontend-monorepo/types'
import type { ReactNode } from 'react'

import { ExclamationmarkTriangleIcon } from '@navikt/aksel-icons'
import { BodyShort } from '@navikt/ds-react'

import type { BeregningResult } from '../../api/beregningTypes'
import type { BeregningDetailRow } from './BeregningDetailTable'
import type { BeregningTableRow } from './BeregningTableWithSum'
import { getFormula } from './formulas'

const formatNumber = (
	value?: number | null,
	minimumFractionDigits?: number
): string =>
	value != null ? value.toLocaleString('nb-NO', { minimumFractionDigits }) : ''

const formatKr = (value?: number | null): string =>
	value != null && value >= 0
		? `${value.toLocaleString('nb-NO', { maximumFractionDigits: 0 })} kr`
		: ''

const formatAar = (value?: number | null): string =>
	value != null ? `${value} år` : ''

export function mapAlderspensjonToRows({
	entry,
	visKap19,
	visKap20,
	simulererMedGjenlevenderett,
	harGjenlevenderett,
	erOvergangskull = false,
	reducedGrunnpensjon = false,
	erEndring = false,
}: {
	entry: SimuleringMaanedligAlderspensjon
	visKap19: boolean
	visKap20: boolean
	simulererMedGjenlevenderett: boolean
	harGjenlevenderett: boolean
	erOvergangskull?: boolean
	reducedGrunnpensjon?: boolean
	erEndring?: boolean
}): BeregningTableRow[] {
	const skjermingstillegg = Math.round(entry.skjermingstillegg ?? 0)

	const gpSuffix = erOvergangskull ? '_4' : '_3'
	const gpPrefix = reducedGrunnpensjon
		? 'formler.grunnpensjon_redusert'
		: 'formler.grunnpensjon'
	const tpSuffix = erOvergangskull ? '_4' : '_3'
	const ptSuffix = erOvergangskull ? '_4' : '_3'
	const ipSuffix = erOvergangskull ? '_3' : '_2'

	return [
		...(visKap19
			? [
					{
						label: 'Grunnpensjon (kap. 19)',
						value: Math.round(entry.grunnpensjonBeloep ?? 0),
						yearlyValue: Math.round(entry.grunnpensjonBeloep ?? 0) * 12,
						formula: getFormula(erEndring ? 'gp3' : `${gpPrefix}${gpSuffix}`),
					},
					{
						label: 'Tilleggspensjon (kap. 19)',
						value: Math.round(entry.tilleggspensjonBeloep ?? 0),
						yearlyValue: Math.round(entry.tilleggspensjonBeloep ?? 0) * 12,
						formula: getFormula(
							erEndring ? 'tp3' : `formler.tilleggspensjon${tpSuffix}`
						),
					},
					{
						label: 'Pensjonstillegg (kap. 19)',
						value: Math.round(entry.pensjonstillegg ?? 0),
						yearlyValue: Math.round(entry.pensjonstillegg ?? 0) * 12,
						formula: getFormula(`formler.pensjonstillegg${ptSuffix}`),
					},
					{
						label: 'Gjenlevendetillegg (kap. 19)',
						value: Math.round(entry.gjenlevendetillegg ?? 0),
						yearlyValue: Math.round(entry.gjenlevendetillegg ?? 0) * 12,
						hide: !simulererMedGjenlevenderett && !harGjenlevenderett,
						showWhenZero: true,
					},
				]
			: []),
		...(visKap20
			? [
					{
						label: 'Inntektspensjon (kap. 20)',
						value: Math.round(entry.inntektspensjonBeloep ?? 0),
						yearlyValue: Math.round(entry.inntektspensjonBeloep ?? 0) * 12,
						formula: getFormula(
							erEndring ? 'ip2' : `formler.inntektspensjon${ipSuffix}`
						),
					},
					{
						label: 'Garantipensjon (kap. 20)',
						value: Math.round(entry.garantipensjonBeloep ?? 0),
						yearlyValue: Math.round(entry.garantipensjonBeloep ?? 0) * 12,
						formula: getFormula(erEndring ? 'gap2' : 'formler.garantipensjon'),
					},
					{
						label: 'Garantitillegg (kap. 20)',
						value: Math.round(entry.garantitilleggBeloep ?? 0),
						yearlyValue: Math.round(entry.garantitilleggBeloep ?? 0) * 12,
					},
				]
			: []),
		{
			label: 'Skjermingstillegg',
			value: skjermingstillegg,
			yearlyValue: skjermingstillegg * 12,
			hide: skjermingstillegg <= 0,
			formula: getFormula('skjerm1'),
		},
		{
			label: 'Minstenivåtillegg individuelt',
			value: Math.round(entry.minstenivaatilleggIndividuelt ?? 0),
			yearlyValue: Math.round(entry.minstenivaatilleggIndividuelt ?? 0) * 12,
		},
	]
}

export function mapOpptjeningEtterKapittel19ToRows(
	opptjening: SimuleringMaanedligAlderspensjon,
	visAarsbelop: boolean,
	grunnbeloep?: number,
	isGradert = false,
	visAndelsbroek = true
): BeregningDetailRow[] {
	return [
		{
			label: 'Andelsbrøk',
			value: formatNumber((opptjening.kapittel19Andel || 0) * 10) + '/10',
			hide: !visAndelsbroek,
		},
		{
			label: 'Grunnbeløp (G)',
			value: formatKr(grunnbeloep),
		},
		{
			label: 'Minste pensjonsnivå',
			value: formatKr(opptjening.minstePensjonsnivaaSats),
		},
		{
			label: 'Forholdstall ved uttak',
			value: formatNumber(opptjening.forholdstall ?? 0, 2),
		},
		{
			label: 'Sluttpoengtall',
			value: formatNumber(opptjening.sluttpoengtall),
			formula: getFormula('sluttpoengtall'),
		},
		{
			label: 'Trygdetid',
			value: formatAar(opptjening.kapittel19Trygdetid),
		},
		{
			label: 'Poengår',
			value:
				formatNumber(
					(opptjening.poengaarFom1992 || 0) + (opptjening.poengaarTom1991 || 0)
				) + ' år',
		},
		{
			label: 'Poengår før 1992 (45 %)',
			value: formatNumber(opptjening.poengaarTom1991 || 0) + ' år',
		},
		{
			label: 'Poengår etter 1991 (42 %)',
			value: formatNumber(opptjening.poengaarFom1992 || 0) + ' år',
		},
		{
			label: 'Basispensjon',
			value: formatKr(opptjening.basispensjonBeloep),
			hide: !visAarsbelop || (opptjening.basispensjonBeloep ?? 0) <= 0,
		},
		{
			label: 'Restpensjon',
			value: formatKr(opptjening.restpensjonBeloep),
			hide:
				!visAarsbelop || !isGradert || (opptjening.restpensjonBeloep ?? 0) <= 0,
		},
	]
}

export function mapOpptjeningEtterKapittel20ToRows(
	opptjening: SimuleringMaanedligAlderspensjon,
	visAndelsbroek = true,
	livsvarigOffentligAfpHarBetydningForInnvilgelse?: boolean | null
): BeregningDetailRow[] {
	return [
		{
			label: 'Andelsbrøk',
			value: formatNumber((opptjening.kapittel20Andel || 0) * 10) + '/10',
			hide: !visAndelsbroek,
		},
		{
			label: 'Delingstall ved uttak',
			value: formatNumber(opptjening.delingstall, 2),
		},
		{
			label: 'Garantipensjonsnivå',
			value: formatKr(opptjening.garantipensjonSats),
		},

		{
			label: 'Pensjonsbeholdning før uttak',
			value: formatKr(opptjening.pensjonsbeholdningFoerUttakBeloep),
			formula: getFormula('pensjonsbeholdning'),
		},
		{
			label: 'Pensjonsbeholdning etter uttak',
			value: formatKr(opptjening.pensjonsbeholdningEtterUttakBeloep ?? 0),
		},
		{
			label: 'Trygdetid',
			value: formatAar(opptjening.kapittel20Trygdetid),
		},
		{
			label: 'AFP påvirket vilkårsprøving',
			value: livsvarigOffentligAfpHarBetydningForInnvilgelse ? 'Ja' : 'Nei',
			hide: livsvarigOffentligAfpHarBetydningForInnvilgelse == null,
		},
	]
}

export function mapPrivatAfp(
	entry?: SimuleringAfpPrivat,
	visKronetillegg = true
): BeregningTableRow[] {
	const kompensasjonstillegg = entry?.kompensasjonstillegg ?? 0
	return [
		{
			label: 'Kompensasjonstillegg',
			value: kompensasjonstillegg,
			yearlyValue: kompensasjonstillegg * 12,
			hide: kompensasjonstillegg <= 0,
			formula: getFormula('afp_privat.kompt1'),
		},
		{
			label: 'Kronetillegg',
			value: entry?.kronetillegg ?? 0,
			yearlyValue: (entry?.kronetillegg ?? 0) * 12,
			hide: !visKronetillegg,
		},
		{
			label: 'Livsvarig del',
			value: entry?.livsvarig ?? 0,
			yearlyValue: (entry?.livsvarig ?? 0) * 12,
			formula: getFormula(
				visKronetillegg ? 'afp_privat.livsvd2' : 'afp_privat.livsvd1'
			),
		},
	]
}

function formatAlder(aar: number, md: number): string {
	return md > 0
		? `${aar} år og ${md} ${md !== 1 ? 'måneder' : 'måned'}`
		: `${aar} år`
}

export function formatAlderTitle(
	aar: number,
	md: number,
	uttaksdato?: string
): string {
	const base = `Pensjon ved ${formatAlder(aar, md)}`
	return uttaksdato ? `${base} (${uttaksdato})` : base
}

export function formatAfpTitle(aar: number, md: number): string {
	return `AFP ved ${formatAlder(aar, md)}`
}

export type ServiceberegnetAfpResult = NonNullable<
	NonNullable<BeregningResult['serviceberegnetAfp']>['beregnetAfp']
>

export function getLivsvarigAfpBeskrivelse({
	harVedtakAP,
	harVedtakLivsvarigAFP,
	harLivsvarigAfpBeloepIVedtak,
	tpOrdningNavn,
	livsvarigAFPBeloepFeilet,
}: {
	harVedtakAP: boolean
	harVedtakLivsvarigAFP: boolean
	harLivsvarigAfpBeloepIVedtak: boolean
	tpOrdningNavn?: string | null
	livsvarigAFPBeloepFeilet?: boolean
}): ReactNode {
	if (harLivsvarigAfpBeloepIVedtak) {
		return 'AFP-beløpet er hentet fra brukerens vedtak om alderspensjon.'
	}

	if (harVedtakAP || harVedtakLivsvarigAFP) {
		const normalAlert = tpOrdningNavn?.trim()
			? `AFP-beløpet er hentet fra ${tpOrdningNavn.trim()}.`
			: 'AFP-beløpet er estimert av Nav og innebærer ikke en vurdering eller bekreftelse av rett til AFP.'

		return livsvarigAFPBeloepFeilet ? (
			<>
				{normalAlert}
				<BodyShort textColor="subtle">
					<ExclamationmarkTriangleIcon
						aria-hidden
						style={{ color: 'var(--ax-text-warning)' }}
					/>{' '}
					AFP har status søkt eller er innvilget frem i tid. Beløpet er derfor
					estimert av Nav.
				</BodyShort>
			</>
		) : (
			normalAlert
		)
	}
	return 'AFP-beløpet er estimert av Nav og innebærer ikke en vurdering eller bekreftelse av rett til AFP.'
}

export function mapLivsvarigOffentligAfpToRows(
	entry: LivsvarigOffentligAFP
): BeregningTableRow[] {
	return [
		{
			label: 'Livsvarig AFP',
			value: entry.maanedligBeloep ?? 0,
			yearlyValue: entry.aarligBeloep,
			showWhenZero: true,
		},
	]
}

export function mapAfpToRows(entry: {
	grunnpensjon: number
	tilleggspensjon: number
	afpTillegg: number
	saertillegg: number
	epsHarPensjon?: boolean | null
}): BeregningTableRow[] {
	return [
		{
			label: 'Grunnpensjon',
			value: Math.round(entry.grunnpensjon),
			yearlyValue: Math.round(entry.grunnpensjon) * 12,
			formula: getFormula('basis_grunnpensjon'),
		},
		{
			label: 'Tilleggspensjon',
			value: Math.round(entry.tilleggspensjon),
			yearlyValue: Math.round(entry.tilleggspensjon) * 12,
			formula: getFormula('basis_tilleggspensjon'),
		},
		{
			label: 'AFP-tillegg',
			value: Math.round(entry.afpTillegg),
			yearlyValue: Math.round(entry.afpTillegg) * 12,
		},
		{
			label: 'Særtillegg',
			value: Math.round(entry.saertillegg),
			yearlyValue: Math.round(entry.saertillegg) * 12,
			formula: getFormula(
				entry.epsHarPensjon ? 'saertillegg_redusert' : 'saertillegg_ordinaer'
			),
		},
	]
}

export function mapServiceAfpOpptjeningRows(
	entry: ServiceberegnetAfpResult
): BeregningDetailRow[] {
	const poengaar = entry.poengar ?? null
	const poengaarF92 = entry.poeangarF92 ?? null
	const poengaarE91 = entry.poeangarE91 ?? null

	return [
		{
			label: 'AFP grad',
			value: `${entry.afpGrad} %`,
		},
		{
			label: 'Tidligere arbeidsinntekt',
			value: formatKr(entry.tidligereArbeidsinntekt),
		},
		{
			label: 'Grunnbeløp (G)',
			value: formatKr(entry.grunnbelop),
		},
		{
			label: 'Sluttpoengtall',
			value:
				entry.sluttpoengtall != null
					? entry.sluttpoengtall.toLocaleString('nb-NO', {
							maximumFractionDigits: 2,
						})
					: '',
			formula: getFormula('sluttpoengtall'),
		},
		{
			label: 'Trygdetid',
			value: entry.trygdetid != null ? `${entry.trygdetid} år` : '',
		},
		{
			label: 'Poengår',
			value: poengaar != null ? `${poengaar} år` : '',
		},
		{
			label: 'Poengår før 1992 (45 %)',
			value: poengaarF92 != null ? `${poengaarF92} år` : '',
		},
		{
			label: 'Poengår etter 1991 (42 %)',
			value: poengaarE91 != null ? `${poengaarE91} år` : '',
		},
	]
}

export function mapTidsbegrensetAfpOpptjeningToRows(
	entry: TidsbegrensetOffentligAFP
): BeregningDetailRow[] {
	const totalPoengaar = entry.poengaarTom1991 + entry.poengaarFom1992
	return [
		{
			label: 'AFP grad',
			value: `${entry.afpGrad} %`,
		},
		{
			label: 'Tidligere arbeidsinntekt',
			value: formatKr(entry.tidligereArbeidsinntekt),
		},
		{
			label: 'Grunnbeløp (G)',
			value: formatKr(entry.grunnbeloep),
		},
		{
			label: 'Sluttpoengtall',
			value: formatNumber(entry.sluttpoengtall, 2),
			formula: getFormula('sluttpoengtall'),
		},
		{
			label: 'Trygdetid',
			value: formatAar(entry.trygdetid),
		},
		{
			label: 'Poengår',
			value: `${totalPoengaar} år`,
		},
		{
			label: 'Poengår før 1992 (45 %)',
			value: `${entry.poengaarTom1991} år`,
		},
		{
			label: 'Poengår etter 1991 (42 %)',
			value: `${entry.poengaarFom1992} år`,
		},
	]
}
