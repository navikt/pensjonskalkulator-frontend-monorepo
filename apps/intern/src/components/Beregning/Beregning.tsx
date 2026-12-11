import {
	SanityContext,
	SanityKortforbehold,
	SanityVilkaarligForbehold,
} from '@pensjonskalkulator-frontend-monorepo/sanity'
import type { LivsvarigOffentligAFP } from '@pensjonskalkulator-frontend-monorepo/types'
import {
	isFoedtEtter1963,
	isOvergangskull,
} from '@pensjonskalkulator-frontend-monorepo/utils'
import {
	calculateUttaksalderAsDate,
	isFoedtFoer1963,
} from '@pensjonskalkulator-frontend-monorepo/utils/alder'
import { useContext, useEffect, useState } from 'react'

import {
	BodyLong,
	BodyShort,
	Box,
	Button,
	Heading,
	Loader,
	Tabs,
	VStack,
} from '@navikt/ds-react'

import {
	erKap19EllerApoteker,
	erLivsvarigAfpAktuell,
} from '../../api/formConditions'
import { mapBeregningParamsToRequest } from '../../api/mapBeregningParams'
import { mapBeregningResultToLagreSpec } from '../../api/mapLagreSimulering'
import {
	useFeatureToggleQuery,
	useGrunnbeloepQuery,
	useInternsimulatorLagreBrevButtonQuery,
	useLagreSimuleringMutation,
	useLivsvarigAFPQuery,
	useOpptjeningQueryForAvdoed,
} from '../../api/queries'
import { formatEndUserDate } from '../../utils/dates'
import { getUttakInfo } from '../../utils/getUttakInfo'
import { selectByUttakAlder } from '../../utils/selectByUttakAlder'
import { SanityAlert } from '../Alerts/SanityAlert'
import { useBeregningContext } from '../BeregningContext'
import { BeregningSection } from '../BeregningSection/BeregningSection'
import { Divider } from '../Divider/Divider'
import { buildForbeholdContext } from '../Forbehold/forbeholdContext'
import { AarligPensjonTable } from './AarligPensjonTable'
import { AfpBeregningSection, type OffentligAfp } from './AfpBeregningSection'
import { OpptjeningTable } from './OpptjeningTable'
import { ServiceAfpBeregningSection } from './ServiceAfpBeregningSection'
import { SimuleringFeil } from './SimuleringFeil'
import {
	formatAfpTitle,
	formatAlderTitle,
	getLivsvarigAfpBeskrivelse,
} from './beregningMappers'

import styles from './Beregning.module.css'

export const Beregning = () => {
	const {
		isBeregningLoading,
		beregning,
		beregningError,
		aktivBeregning,
		person,
		vedtak,
		omstillingsstoenad,
		erApoteker,
		fnr,
		enhetsid,
		submitBeregning,
	} = useBeregningContext()
	const { isSanityLoading } = useContext(SanityContext)
	const { data: grunnbeloep } = useGrunnbeloepQuery()
	const { data: livsvarigAfp } = useLivsvarigAFPQuery({
		fnr,
		enabled: erLivsvarigAfpAktuell({
			foedselsdato: person?.foedselsdato,
			erApoteker: Boolean(erApoteker),
		}),
	})
	const { data: forbeholdInternSynlig } = useFeatureToggleQuery(
		'forbehold-intern-synlig'
	)

	// Midlertidig skjul brev knappen
	const { data: lagreBrevButtonToggle } =
		useInternsimulatorLagreBrevButtonQuery()
	const visLagreBrevButton = lagreBrevButtonToggle?.enabled === true
	const { data: hentPersonButtonToggle } = useFeatureToggleQuery(
		'internsimulator.hent-person-button'
	)
	const visLogViewerButton = hentPersonButtonToggle?.enabled === true
	const visForbehold = forbeholdInternSynlig?.enabled === true
	const lagreSimulering = useLagreSimuleringMutation()
	const erOvergangskull = person && isOvergangskull(person.foedselsdato)
	const erFoedtEtter1963 = person && isFoedtEtter1963(person.foedselsdato)
	const erFoedtFoer1963 = person && isFoedtFoer1963(person.foedselsdato)
	const [activeTab, setActiveTab] = useState('beregning')
	const [visAarsbelop, setVisAarsbelop] = useState(false)

	const { reset: resetLagreSimulering } = lagreSimulering
	useEffect(() => {
		resetLagreSimulering()
	}, [aktivBeregning, resetLagreSimulering])

	const skalBeregneAfpKap19 =
		aktivBeregning?.afp === 'ja_offentlig' &&
		erKap19EllerApoteker(person?.foedselsdato, Boolean(erApoteker))
	const erServiceberegning = aktivBeregning?.afp === 'serviceberegning'
	const beregnesMedGjenlevenderett =
		aktivBeregning?.beregnMedGjenlevenderett === true

	const opptjening = beregning?.opptjeningListe

	const avdoedPid =
		vedtak?.avdoed?.pid || aktivBeregning?.epsOpplysninger?.pid || undefined

	const { data: opptjeningAvdoed, isLoading: isOpptjeningLoading } =
		useOpptjeningQueryForAvdoed(
			avdoedPid,
			aktivBeregning?.beregnMedGjenlevenderett
		)

	const isLoading = isBeregningLoading || isOpptjeningLoading || isSanityLoading

	const loadingOverlay = (
		<div
			role="status"
			aria-live="polite"
			aria-atomic="true"
			className={isLoading ? styles.overlayLoader : 'srOnly'}
		>
			{isLoading && (
				<Loader size="3xlarge" title="Vent litt mens vi beregner pensjon." />
			)}
		</div>
	)

	const tomBeregningSide = (
		<BodyShort size="large" className={styles.tomBeregning}>
			Du har ikke gjort en beregning enda
		</BodyShort>
	)

	const hasBeregning =
		beregning && beregning.vilkaarsproevingsresultat.erInnvilget !== false
	if (!hasBeregning) {
		return (
			<Box
				borderColor="neutral-subtle"
				borderWidth="0 0 0 1"
				position="relative"
				width="100%"
				padding="space-24"
				data-testid="beregning-result"
			>
				{loadingOverlay}
				{beregningError ? (
					<SimuleringFeil
						message={beregningError.message}
						onRetry={submitBeregning}
					/>
				) : (
					!isBeregningLoading && tomBeregningSide
				)}
			</Box>
		)
	}

	const forbeholdContext = buildForbeholdContext({
		aktivBeregning,
		person,
		vedtak,
		omstillingsstoenad,
	})

	const { erGradert, heltUttakAlder, gradertUttakAlder } =
		getUttakInfo(aktivBeregning)

	const heltUttakAarstall = person?.foedselsdato
		? calculateUttaksalderAsDate(
				heltUttakAlder,
				person.foedselsdato
			).getFullYear()
		: null

	const inntektSlutterAarstall =
		person?.foedselsdato &&
		aktivBeregning?.alderAarInntektSlutter != null &&
		aktivBeregning?.alderMdInntektSlutter != null
			? calculateUttaksalderAsDate(
					{
						aar: aktivBeregning.alderAarInntektSlutter,
						maaneder: aktivBeregning.alderMdInntektSlutter,
					},
					person.foedselsdato
				).getFullYear()
			: null

	const tableCount =
		1 +
		(erFoedtFoer1963 ? 1 : 0) +
		(erOvergangskull || erFoedtEtter1963 ? 1 : 0)

	const {
		vedGradertUttak: afpPrivatVedGradertUttak,
		vedHeltUttak: afpPrivatVedHeltUttak,
	} = selectByUttakAlder({
		liste: beregning?.privatAfpListe,
		heltUttakAar: heltUttakAlder.aar,
		gradertUttakAar: gradertUttakAlder?.aar,
	})
	const { vedHeltUttak: afpPrivatVed67Aar } = selectByUttakAlder({
		liste: beregning?.privatAfpListe,
		heltUttakAar: 67,
	})
	const helMaanedligAlderspensjon =
		beregning.maanedligAlderspensjonForKnekkpunkter?.vedHeltUttak
	const gradertMaanedligAlderspensjon =
		beregning.maanedligAlderspensjonForKnekkpunkter?.vedGradertUttak

	const livsvarigOffentligAfpVedUttak = selectByUttakAlder({
		liste: beregning.livsvarigOffentligAfpListe,
		heltUttakAar: heltUttakAlder.aar,
		gradertUttakAar: gradertUttakAlder?.aar,
	})

	const livsvarigOffentligAfpVed67Aar =
		beregning.livsvarigOffentligAfpListe?.find((entry) => entry.alderAar === 67)

	const livsvarigOffentligAfp =
		gradertUttakAlder?.aar === undefined
			? livsvarigOffentligAfpVedUttak.vedHeltUttak
			: livsvarigOffentligAfpVedUttak.vedGradertUttak

	const visLivsvarigOffentligAfp =
		Boolean(beregning.livsvarigOffentligAfpListe?.length) &&
		aktivBeregning?.afp === 'ja_offentlig' &&
		erLivsvarigAfpAktuell({
			foedselsdato: person?.foedselsdato,
			erApoteker: Boolean(erApoteker),
		})

	// Livsvarig offentlig AFP kan finnes uten vedtak om AP, i motsetning til privat AFP.
	let offentligAfpIEgenSeksjon: OffentligAfp | null = null
	if (skalBeregneAfpKap19 && beregning.tidsbegrensetOffentligAfp) {
		offentligAfpIEgenSeksjon = {
			type: 'tidsbegrenset',
			entry: beregning.tidsbegrensetOffentligAfp,
		}
	} else if (
		visLivsvarigOffentligAfp &&
		!(helMaanedligAlderspensjon || gradertMaanedligAlderspensjon) &&
		livsvarigOffentligAfp
	) {
		offentligAfpIEgenSeksjon = {
			type: 'livsvarig',
			entry: livsvarigOffentligAfp,
		}
	}

	const livsvarigAfpIEgenSeksjon =
		offentligAfpIEgenSeksjon?.type === 'livsvarig'
			? offentligAfpIEgenSeksjon.entry
			: undefined

	const aktivRequest = aktivBeregning
		? mapBeregningParamsToRequest(
				aktivBeregning,
				Boolean(erApoteker),
				person,
				grunnbeloep
			)
		: null

	const normertMaanedligAlderspensjon =
		beregning.maanedligAlderspensjonForKnekkpunkter?.vedNormertPensjonsalder

	const erUttaksgradNull = aktivBeregning?.uttaksgrad === 0

	const formatUttaksdatoForAlder = (
		aar: number,
		md: number
	): string | undefined =>
		person?.foedselsdato
			? formatEndUserDate(
					calculateUttaksalderAsDate({ aar, maaneder: md }, person.foedselsdato)
				)
			: undefined

	const heltUttakDato = formatUttaksdatoForAlder(
		erGradert || erUttaksgradNull
			? (aktivBeregning?.alderAarHeltUttak ?? 0)
			: (aktivBeregning?.alderAarUttak ?? 0),
		erGradert || erUttaksgradNull
			? (aktivBeregning?.alderMdHeltUttak ?? 0)
			: (aktivBeregning?.alderMdUttak ?? 0)
	)
	const gradertUttakDato = formatUttaksdatoForAlder(
		aktivBeregning?.alderAarUttak ?? 0,
		aktivBeregning?.alderMdUttak ?? 0
	)
	const normertUttakDato = formatUttaksdatoForAlder(67, 0)

	const titleHeltUttak =
		(aktivBeregning &&
			formatAlderTitle(
				erGradert || erUttaksgradNull
					? (aktivBeregning.alderAarHeltUttak ?? 0)
					: (aktivBeregning.alderAarUttak ?? 0),
				erGradert || erUttaksgradNull
					? (aktivBeregning.alderMdHeltUttak ?? 0)
					: (aktivBeregning.alderMdUttak ?? 0),
				heltUttakDato
			)) ||
		''
	const titleGradertUttak =
		aktivBeregning &&
		formatAlderTitle(
			aktivBeregning.alderAarUttak ?? 0,
			aktivBeregning.alderMdUttak ?? 0,
			gradertUttakDato
		)

	const harAfpPrivat =
		aktivBeregning?.afp === 'ja_privat' ||
		aktivBeregning?.endringAfpPrivat === true

	// Vis AFP ved 0 % AP, men ikke dersom den allerede vises i egen seksjon.
	const visLivsvarigAfpVedNullUttak =
		erUttaksgradNull &&
		visLivsvarigOffentligAfp &&
		livsvarigOffentligAfpVedUttak.vedGradertUttak != null &&
		offentligAfpIEgenSeksjon === null

	const visGradertUttaksseksjon =
		Boolean(gradertMaanedligAlderspensjon) ||
		(erUttaksgradNull && harAfpPrivat) ||
		visLivsvarigAfpVedNullUttak

	const harAfpVedNormertPensjonsalder =
		harAfpPrivat ||
		(visLivsvarigOffentligAfp && offentligAfpIEgenSeksjon === null)

	const shouldRenderNormertAfpBeforeHeltSection =
		harAfpVedNormertPensjonsalder &&
		(Boolean(gradertMaanedligAlderspensjon) || erUttaksgradNull) &&
		(heltUttakAlder.aar ?? 0) > 67 &&
		(gradertUttakAlder?.aar ?? 0) < 67

	const shouldRenderNormertAfpAfterHeltSection =
		harAfpVedNormertPensjonsalder && (heltUttakAlder.aar ?? 0) < 67

	const normertAfpAlderspensjonGrad = shouldRenderNormertAfpBeforeHeltSection
		? (aktivBeregning?.uttaksgrad ?? 0)
		: 100

	const simulererMedGjenlevenderett = Boolean(
		aktivBeregning?.beregnMedGjenlevenderett
	)

	const ufoeretrygdBeregningInfo = 'Uføretrygd vises ikke i beregningen.'

	const reducedGrunnpensjon =
		Boolean(aktivBeregning?.epsHarPensjon) ||
		Boolean(aktivBeregning?.epsHarInntektOver2G)

	const beskrivLivsvarigAfp = (entry?: LivsvarigOffentligAFP | null) =>
		entry &&
		getLivsvarigAfpBeskrivelse({
			afpBeloepKilde: entry.afpBeloepKilde,
			tpOrdningNavn: beregning.livsvarigAfpTpOrdningNavn,
			livsvarigAFPBeloepFeilet: beregning.livsvarigAfpBeloepFeilet,
		})

	const sectionCommonProps = {
		tableCount,
		erFoedtFoer1963,
		erOvergangskull,
		erFoedtEtter1963,
		grunnbeloep: grunnbeloep?.grunnbeløp,
		simulererMedGjenlevenderett,
		reducedGrunnpensjon,
	}
	const showCheckboxOnAfpKap19 =
		!visGradertUttaksseksjon &&
		skalBeregneAfpKap19 &&
		Boolean(beregning.tidsbegrensetOffentligAfp)

	const showCheckboxOnHelt =
		!visGradertUttaksseksjon && !showCheckboxOnAfpKap19 && !erServiceberegning

	const harGjenlevenderett =
		vedtak?.loependeAlderspensjon?.harGjenlevenderett ?? false

	const gradertUttaksseksjon = (
		<BeregningSection
			title={titleGradertUttak || ''}
			{...sectionCommonProps}
			entry={gradertMaanedligAlderspensjon ?? undefined}
			visPrivatAfp={harAfpPrivat}
			privatAfp={afpPrivatVedGradertUttak ?? undefined}
			livsvarigAfpBeskrivelse={beskrivLivsvarigAfp(
				livsvarigOffentligAfpVedUttak.vedGradertUttak
			)}
			livsvarigOffentligAfp={
				visLivsvarigOffentligAfp
					? (livsvarigOffentligAfpVedUttak.vedGradertUttak ?? undefined)
					: undefined
			}
			visKronetillegg={(gradertUttakAlder?.aar ?? 0) < 67}
			alderspensjonGrad={aktivBeregning?.uttaksgrad ?? 0}
			isGradert
			erUttaksgradNull={erUttaksgradNull}
			visAarsbelop={visAarsbelop}
			testId="beregning-section-gradert"
			showVisAarsbelopCheckbox={visGradertUttaksseksjon}
			harGjenlevenderett={harGjenlevenderett}
			onVisAarsbelopChange={setVisAarsbelop}
		/>
	)
	const renderNormertAfpSection = ({ testId }: { testId: string }) => {
		if (
			!shouldRenderNormertAfpBeforeHeltSection &&
			!shouldRenderNormertAfpAfterHeltSection
		) {
			return null
		}
		return (
			<BeregningSection
				title={formatAlderTitle(67, 0, normertUttakDato)}
				{...sectionCommonProps}
				entry={normertMaanedligAlderspensjon ?? undefined}
				visPrivatAfp={harAfpPrivat}
				privatAfp={afpPrivatVed67Aar ?? undefined}
				livsvarigAfpBeskrivelse={beskrivLivsvarigAfp(
					livsvarigOffentligAfpVed67Aar
				)}
				livsvarigOffentligAfp={
					visLivsvarigOffentligAfp
						? (livsvarigOffentligAfpVed67Aar ?? undefined)
						: undefined
				}
				alderspensjonGrad={normertAfpAlderspensjonGrad}
				isGradert
				testId={testId}
				erUttaksgradNull={erUttaksgradNull}
				visAarsbelop={visAarsbelop}
				harGjenlevenderett={harGjenlevenderett}
			/>
		)
	}

	const handleLagreSimulering = () => {
		if (!fnr || !enhetsid || !person) {
			return
		}

		lagreSimulering.mutate(
			{
				fnr,
				spec: mapBeregningResultToLagreSpec(
					beregning,
					person.foedselsdato,
					aktivBeregning,
					enhetsid,
					grunnbeloep?.grunnbeløp,
					aktivRequest?.utenlandsperiodeListe ?? undefined,
					vedtak,
					omstillingsstoenad,
					person,
					livsvarigAfp
				),
			},
			{
				onSuccess: (response) => {
					if (response.url) {
						window.open(response.url, '_blank', 'noopener,noreferrer')
					}
				},
			}
		)
	}

	return (
		<Box
			borderColor="neutral-subtle"
			borderWidth="0 0 0 1"
			className={styles.beregning}
			data-testid="beregning-result"
		>
			{loadingOverlay}
			<div className={styles.scrollContent}>
				{beregningError && (
					<SimuleringFeil
						message={beregningError.message}
						onRetry={submitBeregning}
					/>
				)}
				<Tabs value={activeTab} onChange={setActiveTab} size="small">
					<Tabs.List>
						<Tabs.Tab value="beregning" label="Beregning" />
						{opptjening && <Tabs.Tab value="opptjening" label="Opptjening" />}
						{visForbehold && <Tabs.Tab value="forbehold" label="Forbehold" />}
					</Tabs.List>
					<Tabs.Panel value="beregning" className={styles.tabPanel}>
						{vedtak?.ufoeretrygdgrad && (
							<BodyLong size="small" spacing data-testid="ufoeretrygd-info">
								{ufoeretrygdBeregningInfo}
							</BodyLong>
						)}
						<VStack gap="space-32">
							{/* Serviceberegning: egen AFP-seksjon i stedet for de vanlige AP/AFP-seksjonene. */}
							{erServiceberegning &&
								beregning.serviceberegnetAfp?.beregnetAfp && (
									<ServiceAfpBeregningSection
										title={titleHeltUttak}
										entry={beregning.serviceberegnetAfp.beregnetAfp}
										visAarsbelop={visAarsbelop}
										showVisAarsbelopCheckbox
										onVisAarsbelopChange={setVisAarsbelop}
										testId="beregning-section-helt-afp-serviceberegning"
									/>
								)}

							{/*
								Gradert AP med eventuell privat eller livsvarig offentlig AFP.
								Privat og livsvarig offentlig AFP vises også her ved 0 % AP-uttak.
							*/}
							{!erServiceberegning &&
								visGradertUttaksseksjon &&
								gradertUttaksseksjon}

							{/*
								Privat og livsvarig offentlig AFP: ekstra seksjon ved 67 år mellom gradert/0 % AP
								og helt uttak, når helt uttak starter etter 67 år.
							*/}
							{!erServiceberegning &&
								shouldRenderNormertAfpBeforeHeltSection &&
								renderNormertAfpSection({
									testId: 'beregning-section-gradert-67',
								})}

							{/*
								Tidsbegrenset AFP vises alltid i egen seksjon.
								Livsvarig offentlig AFP vises her når AP-utbetalinger mangler.
							*/}
							{!erServiceberegning && offentligAfpIEgenSeksjon && (
								<AfpBeregningSection
									title={
										livsvarigAfpIEgenSeksjon
											? formatAfpTitle(livsvarigAfpIEgenSeksjon.alderAar, 0)
											: titleHeltUttak
									}
									tableCount={tableCount}
									afp={offentligAfpIEgenSeksjon}
									livsvarigAfpBeskrivelse={beskrivLivsvarigAfp(
										livsvarigAfpIEgenSeksjon
									)}
									testId="beregning-section-offentlig-afp"
									visAarsbelop={visAarsbelop}
									showVisAarsbelopCheckbox={showCheckboxOnAfpKap19}
									onVisAarsbelopChange={setVisAarsbelop}
								/>
							)}

							{/*
								Helt AP-uttak med eventuell privat eller livsvarig offentlig AFP.
								Ved tidsbegrenset AFP vises AP fra 67 år.
								Uten AP er livsvarig AFP allerede vist i egen seksjon og skal ikke gjentas her.
							*/}
							{!erServiceberegning && !livsvarigAfpIEgenSeksjon && (
								<BeregningSection
									title={
										skalBeregneAfpKap19
											? formatAlderTitle(67, 0, normertUttakDato)
											: titleHeltUttak
									}
									{...sectionCommonProps}
									entry={
										skalBeregneAfpKap19
											? (normertMaanedligAlderspensjon ?? undefined)
											: (helMaanedligAlderspensjon ?? undefined)
									}
									visPrivatAfp={harAfpPrivat}
									privatAfp={afpPrivatVedHeltUttak ?? undefined}
									livsvarigAfpBeskrivelse={beskrivLivsvarigAfp(
										livsvarigOffentligAfpVedUttak.vedHeltUttak
									)}
									livsvarigOffentligAfp={
										visLivsvarigOffentligAfp
											? (livsvarigOffentligAfpVedUttak.vedHeltUttak ??
												undefined)
											: undefined
									}
									visKronetillegg={(heltUttakAlder.aar ?? 0) < 67}
									alderspensjonGrad={100}
									visAarsbelop={visAarsbelop}
									testId="beregning-section-helt"
									showVisAarsbelopCheckbox={showCheckboxOnHelt}
									harGjenlevenderett={harGjenlevenderett}
									onVisAarsbelopChange={setVisAarsbelop}
								/>
							)}

							{/*
								Privat og livsvarig offentlig AFP: ekstra seksjon ved 67 år etter helt uttak
								når helt uttak starter før 67 år.
							*/}
							{!erServiceberegning &&
								shouldRenderNormertAfpAfterHeltSection &&
								renderNormertAfpSection({
									testId: 'beregning-section-helt-67',
								})}
						</VStack>

						{/*
							Årsoversikt utenom serviceberegning.
							Livsvarig offentlig AFP inngår ikke i denne tabellen.
						*/}
						{!erServiceberegning && (
							<AarligPensjonTable
								alderspensjonListe={beregning.alderspensjonListe}
								privatAfpListe={beregning.privatAfpListe}
								tidsbegrensetOffentligAfp={beregning.tidsbegrensetOffentligAfp}
								serviceberegnetAfp={beregning.serviceberegnetAfp}
								heltUttakAlder={heltUttakAlder}
								person={person}
								aktivBeregning={aktivBeregning}
							/>
						)}
						<Divider customMargin="32px" />
						<SanityKortforbehold
							id="kortforbehold"
							size="small"
							className={styles.kortforbehold}
						/>
						{visLagreBrevButton && !lagreSimulering.isError && (
							<Button
								className={styles.lagreButton}
								variant="secondary"
								size="small"
								disabled={!fnr || !enhetsid || lagreSimulering.isPending}
								loading={lagreSimulering.isPending}
								onClick={handleLagreSimulering}
							>
								Opprett brev
							</Button>
						)}
						{visLagreBrevButton && lagreSimulering.isError && (
							<SanityAlert id="beregning.opprett-brev-feil">
								<Button
									variant="secondary"
									size="small"
									onClick={handleLagreSimulering}
									data-testid="lagre-brev-feil-retry"
								>
									Prøv på nytt
								</Button>
							</SanityAlert>
						)}
					</Tabs.Panel>
					{opptjening && (
						<Tabs.Panel value="opptjening" className={styles.tabPanel}>
							<VStack gap="space-16">
								<Heading level="3" size="small">
									Inntekt og pensjonsopptjening
								</Heading>
								<OpptjeningTable
									opptjening={opptjening}
									erOvergangskull={erOvergangskull}
									erFoedtEtter1963={erFoedtEtter1963}
									isOpptjeningAvdoedSection={false}
									ufoeretrygdgrad={vedtak?.ufoeretrygdgrad}
									erServiceberegning={erServiceberegning}
									heltUttakAarstall={heltUttakAarstall}
									inntektSlutterAarstall={inntektSlutterAarstall}
									beregnesMedGjenlevenderett={beregnesMedGjenlevenderett}
								/>

								{beregnesMedGjenlevenderett && opptjeningAvdoed && (
									<OpptjeningTable
										opptjening={opptjeningAvdoed}
										erOvergangskull={erOvergangskull}
										erFoedtEtter1963={erFoedtEtter1963}
										isOpptjeningAvdoedSection={true}
										ufoeretrygdgrad={vedtak?.ufoeretrygdgrad}
										erServiceberegning={erServiceberegning}
										beregnesMedGjenlevenderett={beregnesMedGjenlevenderett}
									/>
								)}
							</VStack>
						</Tabs.Panel>
					)}
					{visForbehold && (
						<Tabs.Panel value="forbehold" className={styles.tabPanel}>
							<div className={styles.forbeholdTekst}>
								<SanityVilkaarligForbehold
									ctx={forbeholdContext}
									size="small"
									titleLevel="3"
								/>
							</div>
						</Tabs.Panel>
					)}
				</Tabs>
			</div>
			{visLogViewerButton && beregning.logViewerUrl && (
				<Button
					as="a"
					href={beregning.logViewerUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={styles.logViewerButton}
					size="small"
					iconPosition="right"
					data-testid="log-viewer-link"
				>
					Åpne i logviewer
				</Button>
			)}
		</Box>
	)
}
