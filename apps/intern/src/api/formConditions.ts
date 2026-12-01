import type {
	Sivilstatus,
	Vedtak,
} from '@pensjonskalkulator-frontend-monorepo/types'
import {
	calculateUttaksalderAsDate,
	isFoedtFoer1963,
} from '@pensjonskalkulator-frontend-monorepo/utils/alder'

import { isFoedtEtter1963 } from '../../../../packages/utils/src/alder'
import type { BeregningFormData, InternAfpRadio } from './beregningTypes'

export function getLivsvarigAfpBeloep(vedtak?: Vedtak): number | undefined {
	return (
		//vedtak?.fremtidigAlderspensjon?.livsvarigOffentligAfpMaanedsbeloep ??
		vedtak?.loependeAlderspensjon?.livsvarigOffentligAfpMaanedsbeloep ??
		undefined
	)
}

export function erKap19EllerApoteker(
	foedselsdato: string | undefined,
	erApoteker: boolean
): boolean {
	return !!foedselsdato && (isFoedtFoer1963(foedselsdato) || erApoteker)
}

export function erLivsvarigAfpAktuell({
	foedselsdato,
	erApoteker,
}: {
	foedselsdato: string | undefined
	erApoteker: boolean
}): boolean {
	return Boolean(foedselsdato && isFoedtEtter1963(foedselsdato) && !erApoteker)
}

export function harPartner(sivilstatus: Sivilstatus | null): boolean {
	return (
		sivilstatus !== null &&
		['GIFT', 'REGISTRERT_PARTNER', 'SAMBOER'].includes(sivilstatus as string)
	)
}

export function getPartnerBetegnelse(sivilstatus: Sivilstatus): string {
	if (sivilstatus === 'UOPPGITT') {
		return ''
	}

	switch (sivilstatus) {
		case 'SAMBOER':
			return 'samboer'
		case 'REGISTRERT_PARTNER':
			return 'partner'
		case 'GIFT':
			return 'ektefelle'
		default:
			return 'partner'
	}
}

export function showEpsHarPensjon({
	sivilstatus,
	beregnMedGjenlevenderett,
	erEndring,
	serviceBeregning,
}: {
	sivilstatus: Sivilstatus | null
	beregnMedGjenlevenderett: boolean
	erEndring: boolean
	serviceBeregning: boolean
}): boolean {
	return (
		(erEndring && serviceBeregning && harPartner(sivilstatus)) ||
		(harPartner(sivilstatus) && !beregnMedGjenlevenderett && !erEndring)
	)
}

export function showEpsHarInntektOver2G({
	sivilstatus,
	epsHarPensjon,
	beregnMedGjenlevenderett,
	erEndring,
	serviceBeregning,
}: {
	sivilstatus: Sivilstatus | null
	epsHarPensjon: boolean | null
	beregnMedGjenlevenderett: boolean
	erEndring: boolean
	serviceBeregning: boolean
}): boolean {
	return (
		(erEndring &&
			serviceBeregning &&
			harPartner(sivilstatus) &&
			epsHarPensjon === false) ||
		(harPartner(sivilstatus) &&
			epsHarPensjon === false &&
			!beregnMedGjenlevenderett &&
			!erEndring)
	)
}

export function showGradertUttakFields(uttaksgrad: number | null): boolean {
	return uttaksgrad !== null && uttaksgrad !== 100
}

export function showHeltUttakAlder(uttaksgrad: number | null): boolean {
	return showGradertUttakFields(uttaksgrad)
}

export function showInntektGradertFields(uttaksgrad: number | null): boolean {
	return showGradertUttakFields(uttaksgrad)
}

export function showAlderspensjonFields(
	afp: InternAfpRadio | undefined
): boolean {
	return afp !== undefined
}

export function showHarInntektVedSidenAvUttak(
	uttaksgrad: number | null
): boolean {
	return uttaksgrad !== null
}

export function showInntektHeltFields(
	harInntektVedSidenAvUttak: boolean | null
): boolean {
	return harInntektVedSidenAvUttak === true
}

export function validateGradertUttakRequired(formData: BeregningFormData): {
	alderAarHeltUttak?: string
	alderMdHeltUttak?: string
} {
	const errors: { alderAarHeltUttak?: string; alderMdHeltUttak?: string } = {}

	if (showHeltUttakAlder(formData.uttaksgrad)) {
		if (formData.alderAarHeltUttak === null) {
			errors.alderAarHeltUttak = 'Alder (år) for 100 % uttak er påkrevd'
		}
		if (formData.alderMdHeltUttak === null) {
			errors.alderMdHeltUttak = 'Alder (md.) for 100 % uttak er påkrevd'
		}
	}

	return errors
}

export function showAfpOffentligFields({
	afp,
	foedselsdato,
	erApoteker,
}: {
	afp: InternAfpRadio | undefined
	foedselsdato: string | undefined
	erApoteker: boolean
}): boolean {
	return (
		(afp === 'ja_offentlig' || afp === 'serviceberegning') &&
		erKap19EllerApoteker(foedselsdato, erApoteker)
	)
}

export function isUttakEtterInnevaerendeAar({
	foedselsdato,
	alderAarUttak,
	alderMdUttak,
}: {
	foedselsdato: string | undefined
	alderAarUttak: number | null
	alderMdUttak: number | null
}): boolean {
	if (!foedselsdato || alderAarUttak == null || alderMdUttak == null)
		return false
	const uttaksdato = calculateUttaksalderAsDate(
		{ aar: alderAarUttak, maaneder: alderMdUttak },
		foedselsdato
	)
	return uttaksdato.getFullYear() > new Date().getFullYear()
}
