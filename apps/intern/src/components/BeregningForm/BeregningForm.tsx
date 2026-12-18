import type {
	Sivilstatus,
	TilgangsnektAarsak,
} from '@pensjonskalkulator-frontend-monorepo/types'
import {
	formatInntekt,
	formaterAlderString,
} from '@pensjonskalkulator-frontend-monorepo/utils'
import {
	calculateUttaksalderAsDate,
	getAlderPlus1Maaned,
	isAlder67MaanedenFylt,
	isAlderLikAnnenAlder,
	isAlderOverAnnenAlder,
	isFoedtEtter1963,
} from '@pensjonskalkulator-frontend-monorepo/utils/alder'
import { DATE_ENDUSER_FORMAT } from '@pensjonskalkulator-frontend-monorepo/utils/dates'
import clsx from 'clsx'
import { addMonths, format, parseISO } from 'date-fns'
import { type SubmitEvent, useCallback, useEffect, useState } from 'react'
import { useWatch } from 'react-hook-form'

import { BodyShort, Box, HStack, Heading, VStack } from '@navikt/ds-react'

import { BLOCKING_TILGANG_CODES } from '../../api/beregningTypes'
import {
	erKap19EllerApoteker,
	erLivsvarigAfpAktuell,
	getLivsvarigAfpBeloep,
	getPartnerBetegnelse,
	isUttakEtterInnevaerendeAar,
	showAfpOffentligFields,
	showAlderspensjonFields,
	showEpsHarInntektOver2G,
	showEpsHarPensjon,
	showGradertUttakFields,
	showHarInntektVedSidenAvUttak,
	showHeltUttakAlder,
	showInntektHeltFields,
} from '../../api/formConditions'
import { useGrunnbeloepQuery, useLivsvarigAFPQuery } from '../../api/queries'
import { getUttakInfo } from '../../utils/getUttakInfo'
import { SanityAlert } from '../Alerts/SanityAlert'
import { useBeregningContext } from '../BeregningContext'
import { Divider } from '../Divider/Divider'
import { Gjenlevenderett } from '../Gjenlevenderett/Gjenlevenderett'
import { OpplysningerFraVedtak } from '../OpplysningerFraVedtak/OpplysningerFraVedtak'
import { UtenlandsOpphold } from '../UtenlandsOpphold/UtenlandsOpphold'
import { ButtonBar } from './ButtonBar'
import {
	RHFAlderVelger,
	RHFRadio,
	RHFSelect,
	RHFTextField,
} from './rhf-adapters'
import { useFormValidation } from './useFormValidation'
import {
	getAlderForAfpEndring,
	getForTidligEndringAvUttaksgradDato,
	getUttaksGradArray,
	getVilkaarsproevingDynamicValues,
	showBeregnMedGjenlevenderett,
	showSivilstatus,
} from './utils'

import styles from './BeregningForm.module.css'

const sivilstandOptions: { value: Sivilstatus; label: string }[] = [
	{ value: 'ENKE_ELLER_ENKEMANN', label: 'Enke/enkemann' },
	{ value: 'GJENLEVENDE_PARTNER', label: 'Gjenlevende partner' },
	{ value: 'GIFT', label: 'Gift' },
	{ value: 'REGISTRERT_PARTNER', label: 'Registrert partner' },
	{ value: 'SAMBOER', label: 'Samboer' },
	{ value: 'SEPARERT_PARTNER', label: 'Separert partner' },
	{ value: 'SEPARERT', label: 'Separert' },
	{ value: 'SKILT', label: 'Skilt' },
	{ value: 'SKILT_PARTNER', label: 'Skilt partner' },
	{ value: 'UGIFT', label: 'Ugift' },
]

export const BeregningForm = () => {
	const {
		form,
		aktivBeregning,
		isDirty,
		submitBeregning,
		resetForm,
		person,
		beregning,
		vedtak,
		initialInntektAar,
		erApoteker,
		fnr,
	} = useBeregningContext()

	const visLivsvarigAfp = erLivsvarigAfpAktuell({
		foedselsdato: person?.foedselsdato,
		erApoteker: Boolean(erApoteker),
	})
	const { data: grunnbeloep } = useGrunnbeloepQuery()
	const { data: livsvarigAFP, isError: livsvarigAfpStatusFeilet } =
		useLivsvarigAFPQuery({
			fnr,
			enabled: visLivsvarigAfp,
		})
	const dynamicGrunnbeloep: Record<string, string | number> = grunnbeloep
		? { G: grunnbeloep.grunnbeløp }
		: {}
	const dynamicPensjonsaldre: Record<string, string> = person
		? {
				normertPensjoneringsalder: formaterAlderString(
					person.pensjoneringAldre.normertPensjoneringsalder.aar,
					person.pensjoneringAldre.normertPensjoneringsalder.maaneder
				),
				nedreAldersgrense: formaterAlderString(
					person.pensjoneringAldre.nedreAldersgrense.aar,
					person.pensjoneringAldre.nedreAldersgrense.maaneder
				),
			}
		: {}
	const { validate } = useFormValidation()
	const [isSubmitDisabled, setIsSubmitDisabled] = useState(false)

	const erEndring =
		Boolean(vedtak?.harVedtak && vedtak.loependeAlderspensjon) ||
		Boolean(vedtak?.loependeAlderspensjon && vedtak?.fremtidigAlderspensjon)
	const harVedtakPrivatAFP = erEndring && Boolean(vedtak?.privatAfpFom)
	const harVedtakTidsbegrensetOffentligAFP =
		!erEndring && Boolean(vedtak?.tidsbegrensetOffentligAfpFom)
	const harVedtakLivsvarigAFP = livsvarigAFP?.harLivsvarigOffentligAfp === true
	const harLivsvarigAfpBeloepIVedtak = getLivsvarigAfpBeloep(vedtak) != null
	const nullGradAP = erEndring && vedtak?.loependeAlderspensjon?.grad === 0

	useEffect(() => {
		if (erEndring) {
			form.setValue('endringAP', true)
			form.setValue('endringAfpPrivat', harVedtakPrivatAFP)
		}
	}, [erEndring, harVedtakPrivatAFP, form])

	const { control } = form

	const [
		sivilstatus,
		beregnMedGjenlevenderett,
		epsHarPensjon,
		uttaksgrad,
		harInntektVedSidenAvUttak,
		alderAarUttak,
		alderMdUttak,
		alderAarHeltUttak,
		alderMdHeltUttak,
		afp,
		epsOpplysninger,
		epsTilgangNektAarsak,
	] = useWatch({
		control,
		name: [
			'sivilstatus',
			'beregnMedGjenlevenderett',
			'epsHarPensjon',
			'uttaksgrad',
			'harInntektVedSidenAvUttak',
			'alderAarUttak',
			'alderMdUttak',
			'alderAarHeltUttak',
			'alderMdHeltUttak',
			'afp',
			'epsOpplysninger',
			'epsTilgangNektAarsak',
		] as const,
	})

	const visApotekerLivsvarigAlert =
		erApoteker === null &&
		isFoedtEtter1963(person?.foedselsdato) &&
		afp === 'ja_offentlig'

	const livsvarigAfpBeloepFeil = beregning?.livsvarigAfpBeloepFeil
	const livsvarigAfpFeilAlertId =
		livsvarigAfpBeloepFeil === 'Response not OK'
			? 'afp.klarte-ikke-hente-beløp-livsvarig'
			: livsvarigAfpBeloepFeil === '503' || livsvarigAfpStatusFeilet
				? 'afp.klarte-ikke-sjekke-livsvarig'
				: null
	const livsvarigAfpFeilAlert = livsvarigAfpFeilAlertId ? (
		<SanityAlert id={livsvarigAfpFeilAlertId} className={styles.sanityAlert} />
	) : null

	useEffect(() => {
		if (
			visLivsvarigAfp &&
			harLivsvarigAfpBeloepIVedtak &&
			afp !== 'ja_offentlig'
		) {
			form.setValue('afp', 'ja_offentlig')
		}
	}, [visLivsvarigAfp, harLivsvarigAfpBeloepIVedtak, afp, form])

	const epsRestrictionCode =
		epsTilgangNektAarsak ?? epsOpplysninger?.problem?.tilgangsnekt?.aarsak
	const hasTilgangsbegrensning = BLOCKING_TILGANG_CODES.includes(
		epsRestrictionCode ?? ('' as TilgangsnektAarsak)
	)

	const [alertDismissed, setAlertDismissed] = useState(false)
	const [
		forTidligEndringAvUttaksgradDato,
		setForTidligEndringAvUttaksgradDato,
	] = useState<string | null>(null)

	const [showFremtidigAlderspensjonAlert, setShowFremtidigAlderspensjonAlert] =
		useState<boolean>(false)

	const { initialInntekt } = useBeregningContext()

	useEffect(() => {
		setAlertDismissed(false)
	}, [aktivBeregning])

	const resetAlderVelger = (newAfpValue: string) => {
		if (afp === 'serviceberegning' && newAfpValue !== 'serviceberegning') {
			form.setValue('alderAarUttak', null, { shouldDirty: false })
			form.setValue('alderMdUttak', null, { shouldDirty: false })
		}

		const alderForAfp = getAlderForAfpEndring({
			newAfpValue,
			alderAarUttak,
			foedselsdato: person?.foedselsdato,
		})

		if (alderForAfp) {
			form.setValue('alderAarUttak', alderForAfp.aar, { shouldDirty: true })
			form.setValue('alderMdUttak', alderForAfp.md, { shouldDirty: true })
		}
	}

	useEffect(() => {
		setForTidligEndringAvUttaksgradDato(null)
	}, [alderAarUttak, alderMdUttak, uttaksgrad])

	const handleReset = useCallback(() => {
		setAlertDismissed(true)
		setForTidligEndringAvUttaksgradDato(null)
		resetForm()
	}, [resetForm])

	const handleSubmit = (event?: SubmitEvent) => {
		event?.preventDefault()
		form.clearErrors()
		setForTidligEndringAvUttaksgradDato(null)
		const formData = form.getValues()
		const normalizedFormData = {
			...formData,
			...(formData.harOppholdUtenforNorge !== true
				? { utenlandsOpphold: [] }
				: {}),
			...(inntektVedSidenAvUttakUtenforAldersgrense
				? { harInntektVedSidenAvUttak: false }
				: {}),
		}

		if (formData.harOppholdUtenforNorge !== true) {
			form.setValue('utenlandsOpphold', [], { shouldDirty: false })
		}
		const errors = validate(normalizedFormData, {
			foedselsdato: person?.foedselsdato,
			erEndring,
			hideAfpSporsmaal:
				hideAfpSporsmaal &&
				(!harVedtakLivsvarigAFP || harLivsvarigAfpBeloepIVedtak),
			harVedtakLivsvarigAfp: harVedtakLivsvarigAFP,
			initialInntektAar,
			erApoteker,
		})

		if (Object.keys(errors).length > 0) {
			for (const key of Object.keys(errors) as (keyof typeof errors)[]) {
				const message = errors[key]
				if (message) {
					form.setError(key, { message })
				}
			}
			return
		}

		const tidligsteEndringsdato = getForTidligEndringAvUttaksgradDato({
			vedtak,
			foedselsdato: person?.foedselsdato,
			uttaksgrad: normalizedFormData.uttaksgrad,
			alderAarUttak: normalizedFormData.alderAarUttak,
			alderMdUttak: normalizedFormData.alderMdUttak,
		})

		if (showFremtidigAlderspensjonAlert) {
			return
		}

		const tolvMaanedersRegelCheckGjelderIkke =
			vedtak?.loependeAlderspensjon &&
			vedtak?.fremtidigAlderspensjon &&
			(formData.afp === 'ja_offentlig' || formData.afp === 'serviceberegning')

		if (tidligsteEndringsdato && !tolvMaanedersRegelCheckGjelderIkke) {
			setForTidligEndringAvUttaksgradDato(tidligsteEndringsdato)
			return
		}

		submitBeregning(normalizedFormData)
	}

	const { heltUttakAlder } = getUttakInfo(aktivBeregning)

	const vilkaarAlternativGradert =
		beregning?.vilkaarsproevingsresultat?.alternativ?.gradertUttakAlder
	const vilkaarAlternativHelt =
		beregning?.vilkaarsproevingsresultat?.alternativ?.heltUttakAlder
	const partnerBetegnelse = getPartnerBetegnelse(sivilstatus)
	const initialSivilstatus =
		vedtak?.loependeAlderspensjon?.sivilstatus ?? (person && person.sivilstatus)
	const visGradert =
		beregning?.vilkaarsproevingsresultat?.alternativ?.heltUttakAlder &&
		isAlderLikAnnenAlder(
			beregning?.vilkaarsproevingsresultat?.alternativ?.heltUttakAlder,
			heltUttakAlder
		)

	const erAfpOffentlig = showAfpOffentligFields({
		afp,
		foedselsdato: person?.foedselsdato,
		erApoteker: Boolean(erApoteker),
	})

	const hideAfpSporsmaal =
		beregnMedGjenlevenderett ||
		harVedtakPrivatAFP ||
		harVedtakTidsbegrensetOffentligAFP ||
		harVedtakLivsvarigAFP ||
		harLivsvarigAfpBeloepIVedtak ||
		(nullGradAP && Boolean(vedtak?.tidsbegrensetOffentligAfpFom))

	const serviceBeregning = afp === 'serviceberegning'

	const sivilstatusVisible = showSivilstatus({
		sivilstatus,
		beregnMedGjenlevenderett,
		erEndring,
		serviceBeregning,
	})

	const uttaksGradArray = getUttaksGradArray({
		skalBeregneAFPPrivat: afp === 'ja_privat',
		skalBeregneLivsvarigAFP: afp === 'ja_offentlig' && visLivsvarigAfp,
		erEndring,
		ufoeretrygdgrad: vedtak?.ufoeretrygdgrad,
		alderAarUttak,
	})

	const showAPOgUTOver100Alert =
		vedtak?.ufoeretrygdgrad &&
		afp === 'nei' &&
		uttaksgrad === 100 &&
		alderAarUttak &&
		alderAarUttak < 67

	const showUTOgAFPAlert =
		vedtak?.ufoeretrygdgrad &&
		Boolean(afp === 'ja_privat' || (afp === 'ja_offentlig' && visLivsvarigAfp))

	const showUTOgFolketrygdBeregnetAFPAlert =
		((afp === 'ja_offentlig' && !visLivsvarigAfp) ||
			afp === 'serviceberegning') &&
		vedtak?.ufoeretrygdgrad

	const fremtidigAlderspensjon = vedtak?.fremtidigAlderspensjon
	useEffect(() => {
		setShowFremtidigAlderspensjonAlert(
			Boolean(
				afp !== 'serviceberegning' &&
				vedtak?.loependeAlderspensjon &&
				fremtidigAlderspensjon &&
				person?.foedselsdato !== undefined &&
				alderAarUttak !== null &&
				alderMdUttak !== null &&
				calculateUttaksalderAsDate(
					{ aar: alderAarUttak, maaneder: alderMdUttak },
					person.foedselsdato
				) <
					(fremtidigAlderspensjon.grad === 0 && afp === 'ja_offentlig'
						? parseISO(fremtidigAlderspensjon.fom)
						: addMonths(parseISO(fremtidigAlderspensjon.fom), 1))
			)
		)
	}, [
		afp,
		fremtidigAlderspensjon,
		person?.foedselsdato,
		alderAarUttak,
		alderMdUttak,
	])

	const kanVelgeServiceberegning = person?.foedselsdato
		? erKap19EllerApoteker(person.foedselsdato, Boolean(erApoteker))
		: false

	const kanVelgeOffentligAfp = person?.foedselsdato
		? (erKap19EllerApoteker(person.foedselsdato, Boolean(erApoteker)) ||
				visLivsvarigAfp) &&
			!isAlder67MaanedenFylt(person.foedselsdato)
		: false

	const afpOptions = [
		{ value: 'ja_privat', label: 'Ja, privat' },
		...(kanVelgeOffentligAfp
			? [{ value: 'ja_offentlig', label: 'Ja, offentlig' }]
			: []),
		{ value: 'nei', label: 'Nei' },
		...(kanVelgeServiceberegning
			? [
					{
						value: 'serviceberegning',
						label: 'Serviceberegning AFP for saksbehandler',
					},
				]
			: []),
	]

	const pensjonsgivendeInntektLabel = `Pensjonsgivende årsinntekt ${initialInntektAar}:`
	const pensjonsgivendeInntektValue = `${formatInntekt(initialInntekt)} kr`
	const forrigeAar = new Date().getFullYear() - 1
	const uttaksAar =
		person?.foedselsdato && alderAarUttak !== null && alderMdUttak !== null
			? calculateUttaksalderAsDate(
					{ aar: alderAarUttak, maaneder: alderMdUttak },
					person.foedselsdato
				).getFullYear()
			: null
	const harUttakIForrigeAarEllerTidligere =
		uttaksAar !== null && uttaksAar <= forrigeAar
	const harIkkeForrigeAarsInntekt =
		initialInntektAar !== forrigeAar && !harUttakIForrigeAarEllerTidligere

	const harAlderUttak = alderAarUttak !== null && alderMdUttak !== null
	const brukerHeltUttakAlder = showHeltUttakAlder(uttaksgrad)
	const minAlderInntektSlutter =
		harAlderUttak &&
		getAlderPlus1Maaned({
			aar: (brukerHeltUttakAlder ? alderAarHeltUttak : null) ?? alderAarUttak,
			maaneder:
				(brukerHeltUttakAlder ? alderMdHeltUttak : null) ?? alderMdUttak,
		})
	const maksAlderInntektSlutter = { aar: 75, maaneder: 0 }
	const inntektVedSidenAvUttakUtenforAldersgrense =
		!!minAlderInntektSlutter &&
		isAlderOverAnnenAlder(minAlderInntektSlutter, maksAlderInntektSlutter)

	const livsvarigAFPText = harVedtakLivsvarigAFP
		? harLivsvarigAfpBeloepIVedtak
			? 'Brukeren har livsvarig AFP i offentlig sektor. Beløpet vil inkluderes i vilkårsprøvingen av alderspensjon.'
			: 'Brukeren har livsvarig AFP i offentlig sektor fra tjenestepensjonsordning.'
		: ''

	const afpSporsmaal = harVedtakLivsvarigAFP ? (
		<>
			<VStack gap="space-24">
				<VStack gap="space-8">
					<Heading level="3" size="xsmall">
						AFP
					</Heading>
					<BodyShort size="small">{livsvarigAFPText}</BodyShort>
				</VStack>
				{!harLivsvarigAfpBeloepIVedtak && (
					<VStack gap="space-8">
						<RHFRadio
							name="afp"
							legend="Skal AFP-beløp hentes i beregningen?"
							options={[
								{ value: 'ja_offentlig', label: 'Ja' },
								{ value: 'nei', label: 'Nei' },
							]}
							testid="afp"
							onChange={() => setAlertDismissed(true)}
						/>
						{afp === 'ja_offentlig' && (
							<VStack gap="space-16">
								<SanityAlert
									id="beregning.livsvarig-AFP-forvaltes-ikke"
									className={styles.sanityAlert}
								/>
								{livsvarigAfpFeilAlert}
							</VStack>
						)}
						{visApotekerLivsvarigAlert && (
							<SanityAlert
								id="apoteker.beregning-med-afp-feil"
								className={styles.sanityAlert}
							/>
						)}
					</VStack>
				)}
			</VStack>
			<Divider noMargin />
		</>
	) : (
		!hideAfpSporsmaal && (
			<>
				<VStack gap="space-16">
					<VStack gap="space-8">
						<RHFRadio
							name="afp"
							legend="Skal AFP inkluderes?"
							options={afpOptions}
							gap="space-24"
							testid="afp"
							onChange={(value) => {
								setAlertDismissed(true)
								resetAlderVelger(value)
							}}
						/>
						{afp === 'ja_offentlig' && visLivsvarigAfp && (
							<VStack gap="space-16">
								<SanityAlert
									id="beregning.livsvarig-AFP-forvaltes-ikke"
									className={styles.sanityAlert}
								/>
								{livsvarigAfpFeilAlert}
							</VStack>
						)}
					</VStack>
					{showUTOgAFPAlert && (
						<SanityAlert
							id="beregning.ufoeretrygd-med-sim-ap-og-afp-privat"
							className={styles.sanityAlert}
						/>
					)}
					{showUTOgFolketrygdBeregnetAFPAlert && (
						<SanityAlert
							id="beregning.ufoeretrygd-med-sim-ap-og-afp-offentlig-eller-service-beregning"
							className={styles.sanityAlert}
						/>
					)}
					{visApotekerLivsvarigAlert && (
						<SanityAlert
							id="apoteker.beregning-med-afp-feil"
							className={styles.sanityAlert}
						/>
					)}
				</VStack>
				<Divider noMargin />
			</>
		)
	)

	return (
		<Box as="form" onSubmit={handleSubmit} className={styles.beregningForm}>
			<Box className={styles.section}>
				{erEndring && (
					<>
						<OpplysningerFraVedtak vedtak={vedtak} />
						<Divider noMargin />
					</>
				)}
				{initialSivilstatus &&
					showBeregnMedGjenlevenderett({
						initialSivilstatus,
						person,
						harGjenlevenderett:
							vedtak?.loependeAlderspensjon?.harGjenlevenderett,
						erApoteker: Boolean(erApoteker),
						kanBeregneMedGjenlevenderett:
							(vedtak && vedtak.gjenlevenderett != null) ?? false,
					}) && (
						<>
							<Gjenlevenderett />
							{!beregnMedGjenlevenderett && !hasTilgangsbegrensning && (
								<Divider noMargin />
							)}
						</>
					)}

				{!hasTilgangsbegrensning && (
					<>
						{erEndring && afpSporsmaal}

						{sivilstatusVisible && (
							<RHFSelect
								name="sivilstatus"
								testId="sivilstatus-select"
								label="Sivilstatus ved uttak"
								className={styles.selectWrapper}
							>
								{(initialSivilstatus === 'UOPPGITT' ||
									initialSivilstatus === 'UNKNOWN') && <option value="" />}
								{sivilstandOptions.map(({ value, label }) => {
									return (
										<option key={value} value={value ?? ''}>
											{label}
										</option>
									)
								})}
							</RHFSelect>
						)}

						{showEpsHarPensjon({
							sivilstatus,
							beregnMedGjenlevenderett,
							erEndring,
							serviceBeregning,
						}) && (
							<RHFRadio
								name="epsHarPensjon"
								testid="eps-har-pensjon"
								legend={`Mottar ${partnerBetegnelse} pensjon, uføretrygd eller AFP ved uttak?`}
								gap="space-24"
							/>
						)}

						{showEpsHarInntektOver2G({
							sivilstatus,
							epsHarPensjon,
							beregnMedGjenlevenderett,
							erEndring,
							serviceBeregning,
						}) && (
							<RHFRadio
								name="epsHarInntektOver2G"
								testid="eps-har-inntekt-over-2g"
								legend={`Vil ${partnerBetegnelse} ha inntekt over 2G ${grunnbeloep ? ` (${formatInntekt(2 * grunnbeloep.grunnbeløp)} kr)` : ''} ved uttak?`}
								gap="space-24"
							/>
						)}

						{(!erEndring || serviceBeregning) && (
							<>
								<Divider noMargin />
								<UtenlandsOpphold
									onSubmitDisabledChange={setIsSubmitDisabled}
								/>
								<Divider noMargin />
							</>
						)}

						{!erEndring && afpSporsmaal}

						{forTidligEndringAvUttaksgradDato && (
							<SanityAlert
								id="beregning.ugyldig-uttaksgrad.12-maaneder"
								className={styles.sanityAlert}
								dynamicValues={{
									...dynamicGrunnbeloep,
									...dynamicPensjonsaldre,
									'tidligst-endring-uttaksgrad-dato':
										forTidligEndringAvUttaksgradDato,
								}}
							/>
						)}
						{beregning?.vilkaarsproevingsresultat?.erInnvilget === false &&
							vilkaarAlternativHelt &&
							!alertDismissed && (
								<div data-testid="vilkaarsproeving-alert">
									<SanityAlert
										id={
											vilkaarAlternativGradert && !visGradert
												? 'beregning.vilkaarsproeving.ikke_nok_opptjening_gradert'
												: 'beregning.vilkaarsproeving.ikke_nok_opptjening'
										}
										className={styles.sanityAlert}
										dynamicValues={{
											...dynamicGrunnbeloep,
											...dynamicPensjonsaldre,
											...getVilkaarsproevingDynamicValues({
												heltUttakAlder: vilkaarAlternativHelt,
												gradertUttakAlder: vilkaarAlternativGradert,
												uttaksgrad:
													beregning.vilkaarsproevingsresultat?.alternativ
														?.uttaksgrad,
												visGradert: Boolean(visGradert),
											}),
										}}
									/>
								</div>
							)}
						{beregning?.problem?.kode === 'UTILSTREKKELIG_TRYGDETID' &&
							!alertDismissed && (
								<SanityAlert
									id="beregning.vilkaarsproeving.kan-ikke-beregne"
									className={clsx(styles.sanityAlert, styles.kompaktAlert)}
								/>
							)}
						{(showAlderspensjonFields(afp) || hideAfpSporsmaal) && (
							<>
								{(afp === 'serviceberegning' || afp === 'ja_offentlig') &&
									erKap19EllerApoteker(
										person?.foedselsdato,
										Boolean(erApoteker)
									) &&
									beregning?.vilkaarsproevingsresultat.erInnvilget === false &&
									!alertDismissed && (
										<SanityAlert
											id="afp.vilkaarsproeving.vilkaar-ikke-oppfylt"
											className={styles.sanityAlert}
										/>
									)}
								{afp !== 'serviceberegning' && (
									<RHFTextField
										name="aarligInntektFoerUttakBeloep"
										testId="inntekt-foer-uttak"
										label={`Pensjonsgivende årsinntekt frem til ${erEndring ? 'endring' : 'uttak'}`}
										description={
											initialInntektAar
												? `Forhåndsutfylt med inntekt for ${initialInntektAar}`
												: undefined
										}
									/>
								)}

								{showFremtidigAlderspensjonAlert && (
									<SanityAlert
										id="beregning.fremtidigAlderspensjon"
										className={styles.sanityAlert}
										dynamicValues={{
											...dynamicGrunnbeloep,
											...dynamicPensjonsaldre,
											grad: fremtidigAlderspensjon?.grad ?? 100,
											vedtakDato: fremtidigAlderspensjon
												? format(
														parseISO(fremtidigAlderspensjon.fom),
														DATE_ENDUSER_FORMAT
													)
												: '',
											tidligstEndringDato: fremtidigAlderspensjon
												? format(
														fremtidigAlderspensjon.grad === 0 &&
															afp === 'ja_offentlig'
															? parseISO(fremtidigAlderspensjon.fom)
															: addMonths(
																	parseISO(fremtidigAlderspensjon.fom),
																	1
																),
														DATE_ENDUSER_FORMAT
													)
												: '',
										}}
									/>
								)}

								<RHFAlderVelger
									aarName="alderAarUttak"
									mdName="alderMdUttak"
									aarTestId="alder-uttak-aar"
									mdTestId="alder-uttak-md"
									foedselsdato={person?.foedselsdato}
									foersteVisteSluttalder={
										person?.pensjoneringAldre?.oevreAldersgrense
									}
									erServiceberegning={afp === 'serviceberegning'}
									{...(afp === 'serviceberegning'
										? {
												minAlder: { aar: 62, maaneder: 0 },
												maxAlder: { aar: 66, maaneder: 11 },
											}
										: {
												...(erAfpOffentlig
													? { maxAlder: { aar: 66, maaneder: 11 } }
													: {}),
											})}
								/>

								{erAfpOffentlig && (
									<>
										{afp === 'serviceberegning' &&
											alderAarUttak !== null &&
											alderMdUttak !== null && (
												<>
													{!harUttakIForrigeAarEllerTidligere && (
														<HStack gap="space-4">
															<BodyShort size="small" weight="semibold">
																{pensjonsgivendeInntektLabel}
															</BodyShort>
															<BodyShort size="small">
																{pensjonsgivendeInntektValue}
															</BodyShort>
														</HStack>
													)}
													{harIkkeForrigeAarsInntekt && (
														<RHFTextField
															name="pensjonsgivendeInntektForrigeAar"
															label={`Pensjonsgivende årsinntekt ${forrigeAar}`}
														/>
													)}
													{isUttakEtterInnevaerendeAar({
														foedselsdato: person?.foedselsdato,
														alderAarUttak,
														alderMdUttak,
													}) && (
														<RHFTextField
															name="pensjonsgivendeInntektFremTilUttak"
															label={`Pensjonsgivende årsinntekt frem til ${erEndring ? 'endring' : 'uttak'}`}
														/>
													)}
												</>
											)}

										{(afp !== 'serviceberegning' || harAlderUttak) && (
											<>
												<RHFTextField
													name="inntektSisteMaanedFoerUttak"
													label="Inntekt siste måned før uttak"
													testId="inntekt-siste-maaned-foer-uttak"
												/>
												<RHFTextField
													name="aarsinntektSamtidigMedAfp"
													label="Årsinntekt samtidig med AFP"
													testId="aarsinntekt-samtidig-med-afp"
												/>
											</>
										)}
									</>
								)}

								{!erAfpOffentlig && (
									<>
										<RHFSelect
											name="uttaksgrad"
											testId="uttaksgrad"
											label="Uttaksgrad"
											className={styles.selectWrapper}
											numeric
										>
											{uttaksgrad == null && <option value="" />}
											{uttaksGradArray.map((grad) => (
												<option key={grad} value={String(grad)}>
													{grad} %
												</option>
											))}
										</RHFSelect>
										{showAPOgUTOver100Alert && (
											<SanityAlert
												id="beregning.ufoeretrygd-og-sim-AP-med-uttaksgrad-100"
												className={styles.sanityAlert}
											/>
										)}

										{showGradertUttakFields(uttaksgrad) && (
											<RHFTextField
												name="pensjonsgivendeInntektVedSidenAvGradertUttak"
												testId="inntekt-vsa-gradert-uttak"
												label={`Pensjonsgivende inntekt ved siden av ${uttaksgrad} % uttak`}
											/>
										)}

										{brukerHeltUttakAlder && (
											<RHFAlderVelger
												aarName="alderAarHeltUttak"
												mdName="alderMdHeltUttak"
												aarTestId="alder-helt-uttak-aar"
												mdTestId="alder-helt-uttak-md"
												aarLabel="Alder (år) for 100 % uttak"
												mdLabel="Alder (md.) for 100 % uttak"
												foedselsdato={person?.foedselsdato}
												foersteVisteSluttalder={
													person?.pensjoneringAldre?.oevreAldersgrense
												}
												{...(alderAarUttak !== null && alderMdUttak !== null
													? {
															minAlder: {
																aar:
																	alderMdUttak >= 11
																		? alderAarUttak + 1
																		: alderAarUttak,
																maaneder: (alderMdUttak + 1) % 12,
															},
														}
													: {})}
											/>
										)}
										{showHarInntektVedSidenAvUttak(uttaksgrad) &&
											(inntektVedSidenAvUttakUtenforAldersgrense ? (
												<BodyShort size="small">
													Du kan fortsatt beregne pensjonen, men med denne
													uttaksalderen kan du ikke legge inn inntekt ved siden
													av full pensjon.
												</BodyShort>
											) : (
												<RHFRadio
													name="harInntektVedSidenAvUttak"
													testid="har-inntekt-vsa-helt-uttak"
													legend="Har bruker inntekt ved siden av 100 % uttak?"
													gap="space-24"
												/>
											))}

										{!inntektVedSidenAvUttakUtenforAldersgrense &&
											showInntektHeltFields(harInntektVedSidenAvUttak) && (
												<>
													<RHFTextField
														name="pensjonsgivendeInntektVedSidenAvUttak"
														testId="inntekt-vsa-helt-uttak"
														label="Pensjonsgivende inntekt ved siden av 100 % uttak"
													/>

													<RHFAlderVelger
														aarName="alderAarInntektSlutter"
														mdName="alderMdInntektSlutter"
														aarTestId="alder-inntekt-slutter-aar"
														mdTestId="alder-inntekt-slutter-md"
														aarLabel="Alder (år) inntekt slutter"
														mdLabel="Alder (md.) inntekt slutter"
														foedselsdato={person?.foedselsdato}
														maxAlder={maksAlderInntektSlutter}
														{...(minAlderInntektSlutter
															? { minAlder: minAlderInntektSlutter }
															: {})}
													/>
												</>
											)}
									</>
								)}
							</>
						)}
					</>
				)}
			</Box>
			{!hasTilgangsbegrensning && (
				<ButtonBar
					onReset={handleReset}
					isDirty={isDirty}
					harAktivBeregning={!!aktivBeregning}
					isSubmitDisabled={isSubmitDisabled}
				/>
			)}
		</Box>
	)
}
