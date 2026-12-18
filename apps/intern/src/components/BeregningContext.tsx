import type {
	OmstillingsstoenadOgGjenlevende,
	PersonInternV1,
	Sivilstatus,
	Vedtak,
} from '@pensjonskalkulator-frontend-monorepo/types'
import { calculateUttaksalderAsDate } from '@pensjonskalkulator-frontend-monorepo/utils/alder'
import {
	type ReactNode,
	createContext,
	useCallback,
	useContext,
	useEffect,
	useState,
} from 'react'
import {
	FormProvider,
	type UseFormReturn,
	useForm,
	useWatch,
} from 'react-hook-form'

import {
	type BeregningFormData,
	type BeregningParams,
	type BeregningResult,
	defaultBeregningFormData,
} from '../api/beregningTypes'
import {
	erKap19EllerApoteker,
	erLivsvarigAfpAktuell,
	getLivsvarigAfpBeloep,
	harPartner,
	showAfpOffentligFields,
} from '../api/formConditions'
import { mapBeregningParamsToRequest } from '../api/mapBeregningParams'
import {
	useBeregningQuery,
	useDecryptPidQuery,
	useErApotekerQuery,
	useGrunnbeloepQuery,
	useLivsvarigAFPQuery,
	useOmstillingsstoenadQuery,
	usePersonQuery,
	useVedtakQuery,
} from '../api/queries'
import { getEnhetsidFromUrl, getPidFromUrl } from '../utils'

interface BeregningContextValue {
	form: UseFormReturn<BeregningFormData>
	aktivBeregning: BeregningParams | null
	isDirty: boolean
	beregning: BeregningResult | undefined
	isBeregningLoading: boolean
	beregningError: Error | null
	fnr: string | undefined
	enhetsid: string | undefined
	person: PersonInternV1 | undefined
	vedtak: Vedtak | undefined
	initialInntektAar?: number
	initialInntekt?: number
	omstillingsstoenad: OmstillingsstoenadOgGjenlevende | undefined
	erApoteker: boolean | null
	submitBeregning: (formData: BeregningFormData) => void
	retryBeregning: () => void
	resetForm: () => void
}

const BeregningContext = createContext<BeregningContextValue | null>(null)

interface BeregningProviderProps {
	children: ReactNode
	initialInntekt?: number
	initialInntektAar?: number
	initialSivilstatus?: Sivilstatus
}

const cloneBeregningParams = (values: BeregningFormData): BeregningParams =>
	structuredClone(values)

export function BeregningProvider({
	children,
	initialInntekt,
	initialInntektAar,
	initialSivilstatus,
}: BeregningProviderProps) {
	const form = useForm<BeregningFormData>({
		defaultValues: {
			...defaultBeregningFormData,
			...(initialInntekt !== undefined
				? { aarligInntektFoerUttakBeloep: initialInntekt }
				: {}),
			...(initialSivilstatus ? { sivilstatus: initialSivilstatus } : {}),
		},
		mode: 'onChange',
	})

	// Reset dirty state on mount to ensure clean initial state
	useEffect(() => {
		form.reset(
			{
				...defaultBeregningFormData,
				...(initialInntekt !== undefined
					? { aarligInntektFoerUttakBeloep: initialInntekt }
					: {}),
				...(initialSivilstatus ? { sivilstatus: initialSivilstatus } : {}),
			},
			{ keepValues: true, keepDirty: false }
		)
	}, [])

	const [aktivBeregning, setAktivBeregning] = useState<BeregningParams | null>(
		null
	)
	const [pendingBeregning, setPendingBeregning] =
		useState<BeregningParams | null>(null)
	const [submitCount, setSubmitCount] = useState(0)

	const pid = getPidFromUrl()
	const { data: fnr } = useDecryptPidQuery(pid)
	const { data: person } = usePersonQuery(fnr)
	const { data: vedtak } = useVedtakQuery(fnr)
	const { data: grunnbeloep } = useGrunnbeloepQuery()
	const { data: omstillingsstoenad } = useOmstillingsstoenadQuery(fnr)
	const { data: erApoteker } = useErApotekerQuery(fnr)

	const enhetsid = getEnhetsidFromUrl()

	const { isDirty: formIsDirty } = form.formState
	const isDirty =
		(!!pendingBeregning && formIsDirty) ||
		(!!aktivBeregning && !pendingBeregning)

	const [
		sivilstatus,
		epsHarPensjon,
		harInntektVedSidenAvUttak,
		uttaksgrad,
		beregnMedGjenlevenderett,
		afp,
		alderAarUttak,
		alderMdUttak,
	] = useWatch({
		control: form.control,
		name: [
			'sivilstatus',
			'epsHarPensjon',
			'harInntektVedSidenAvUttak',
			'uttaksgrad',
			'beregnMedGjenlevenderett',
			'afp',
			'alderAarUttak',
			'alderMdUttak',
		] as const,
	})

	const { data: livsvarigAfpStatus } = useLivsvarigAFPQuery({
		fnr,
		enabled: erLivsvarigAfpAktuell({
			foedselsdato: person?.foedselsdato,
			erApoteker: Boolean(erApoteker),
		}),
	})

	const skalBeregneAfpKap19 =
		(afp === 'ja_offentlig' || afp === 'serviceberegning') &&
		!!person?.foedselsdato &&
		erKap19EllerApoteker(person.foedselsdato, !!erApoteker)

	useEffect(() => {
		const sivilstatusFromVedtak = vedtak?.loependeAlderspensjon?.sivilstatus
		const sivilstatusValue = sivilstatusFromVedtak ?? person?.sivilstatus
		if (sivilstatusValue) {
			form.setValue('sivilstatus', sivilstatusValue, { shouldDirty: false })
		}
	}, [vedtak?.loependeAlderspensjon?.sivilstatus, person?.sivilstatus, form])

	useEffect(() => {
		if (beregnMedGjenlevenderett) {
			form.setValue('afp', undefined, { shouldDirty: false })
		}
	}, [beregnMedGjenlevenderett, form])

	useEffect(() => {
		if (
			!showAfpOffentligFields({
				afp,
				foedselsdato: person?.foedselsdato,
				erApoteker: !!erApoteker,
			})
		) {
			form.setValue('inntektSisteMaanedFoerUttak', null, {
				shouldDirty: false,
			})
			form.setValue('aarsinntektSamtidigMedAfp', 0, {
				shouldDirty: false,
			})
		}
	}, [afp, person?.foedselsdato, form])

	useEffect(() => {
		if (!harPartner(sivilstatus)) {
			form.setValue('epsHarPensjon', null, { shouldDirty: false })
			form.setValue('epsHarInntektOver2G', null, { shouldDirty: false })
		}
	}, [sivilstatus, form])

	useEffect(() => {
		if (epsHarPensjon !== false) {
			form.setValue('epsHarInntektOver2G', null, { shouldDirty: false })
		}
	}, [epsHarPensjon, form])

	useEffect(() => {
		if (harInntektVedSidenAvUttak !== true) {
			form.setValue('pensjonsgivendeInntektVedSidenAvUttak', 0, {
				shouldDirty: false,
			})
			form.setValue('alderAarInntektSlutter', null, { shouldDirty: false })
			form.setValue('alderMdInntektSlutter', null, { shouldDirty: false })
		}
	}, [harInntektVedSidenAvUttak, form])

	const visHarInntektVedSidenAvUttak =
		uttaksgrad !== null &&
		!showAfpOffentligFields({
			afp,
			foedselsdato: person?.foedselsdato,
			erApoteker: !!erApoteker,
		})

	useEffect(() => {
		if (!visHarInntektVedSidenAvUttak) {
			form.setValue('harInntektVedSidenAvUttak', null, {
				shouldDirty: false,
			})
		} else if (harInntektVedSidenAvUttak === null) {
			form.setValue('harInntektVedSidenAvUttak', false, {
				shouldDirty: false,
			})
		}
	}, [visHarInntektVedSidenAvUttak, harInntektVedSidenAvUttak, form])

	useEffect(() => {
		if (uttaksgrad === null || uttaksgrad === 100) {
			form.setValue('aarligInntektVsaPensjonGradertUttak', null, {
				shouldDirty: false,
			})
			form.setValue('alderAarHeltUttak', null, { shouldDirty: false })
			form.setValue('alderMdHeltUttak', null, { shouldDirty: false })
			form.setValue('pensjonsgivendeInntektVedSidenAvGradertUttak', 0, {
				shouldDirty: false,
			})
			form.setValue('alderAarInntektGradertSlutter', null, {
				shouldDirty: false,
			})
			form.setValue('alderMdInntektGradertSlutter', null, {
				shouldDirty: false,
			})
		}
	}, [uttaksgrad, form])

	useEffect(() => {
		if (skalBeregneAfpKap19) {
			form.setValue('pensjonsgivendeInntektVedSidenAvGradertUttak', 0, {
				shouldDirty: false,
			})
			form.setValue('pensjonsgivendeInntektVedSidenAvUttak', 0, {
				shouldDirty: false,
			})
			form.setValue('alderMdHeltUttak', null, {
				shouldDirty: false,
			})
			form.setValue('alderAarHeltUttak', null, {
				shouldDirty: false,
			})
			form.setValue('uttaksgrad', null, {
				shouldDirty: false,
			})
		}
	}, [skalBeregneAfpKap19, form])

	const harAlderUttak = alderAarUttak !== null && alderMdUttak !== null
	const forrigeAar = new Date().getFullYear() - 1
	const uttaksAar =
		person?.foedselsdato && harAlderUttak
			? calculateUttaksalderAsDate(
					{ aar: alderAarUttak, maaneder: alderMdUttak },
					person.foedselsdato
				).getFullYear()
			: null
	const harUttakIForrigeAarEllerTidligere =
		uttaksAar !== null && uttaksAar <= forrigeAar
	const harIkkeForrigeAarsInntekt =
		initialInntektAar !== forrigeAar && !harUttakIForrigeAarEllerTidligere

	useEffect(() => {
		if (!harAlderUttak) {
			form.setValue('pensjonsgivendeInntektForrigeAar', null, {
				shouldDirty: false,
				shouldValidate: false,
			})
			form.setValue('pensjonsgivendeInntektFremTilUttak', null, {
				shouldDirty: false,
				shouldValidate: false,
			})
			form.setValue('inntektSisteMaanedFoerUttak', null, {
				shouldDirty: false,
				shouldValidate: false,
			})
			form.setValue('aarsinntektSamtidigMedAfp', 0, {
				shouldDirty: false,
				shouldValidate: false,
			})
		}
	}, [harAlderUttak, form])

	useEffect(() => {
		if (!harIkkeForrigeAarsInntekt) {
			form.setValue('pensjonsgivendeInntektForrigeAar', null, {
				shouldDirty: false,
				shouldValidate: false,
			})
		}
	}, [harIkkeForrigeAarsInntekt, form])

	const submitBeregning = useCallback(
		(formData: BeregningFormData) => {
			const values = cloneBeregningParams(formData)
			if (values.beregnMedGjenlevenderett && !values.epsOpplysninger) {
				values.beregnMedGjenlevenderett = false
			}
			setPendingBeregning(values)
			setSubmitCount((c) => c + 1)
			form.reset(form.getValues(), { keepValues: true })
		},
		[form]
	)

	const retryBeregning = useCallback(() => {
		setSubmitCount((count) => count + 1)
	}, [])

	const resetForm = useCallback(() => {
		const { endringAP, endringAfpPrivat, vedtakInfoAvdoed } = form.getValues()

		form.reset({
			...defaultBeregningFormData,
			...(person?.sivilstatus ? { sivilstatus: person.sivilstatus } : {}),
			...(initialSivilstatus ? { sivilstatus: initialSivilstatus } : {}),
			...{
				...(initialInntekt !== undefined
					? { aarligInntektFoerUttakBeloep: initialInntekt }
					: {}),
			},
			endringAP,
			endringAfpPrivat,
			vedtakInfoAvdoed,
		})
		setPendingBeregning(null)
	}, [form, person?.sivilstatus, initialSivilstatus, initialInntekt])

	const skalHenteLivsvarigAfpBeloep =
		livsvarigAfpStatus?.harLivsvarigOffentligAfp === true &&
		getLivsvarigAfpBeloep(vedtak) == null &&
		pendingBeregning?.afp === 'ja_offentlig'

	const pendingRequest = pendingBeregning
		? mapBeregningParamsToRequest(
				pendingBeregning,
				Boolean(erApoteker),
				person,
				grunnbeloep,
				vedtak
			)
		: null

	const {
		data: beregning,
		isFetching: isBeregningLoading,
		error: beregningError,
	} = useBeregningQuery(
		fnr,
		pendingRequest,
		submitCount,
		skalHenteLivsvarigAfpBeloep,
		person?.foedselsdato
	)

	useEffect(() => {
		if (!isBeregningLoading && pendingBeregning && !beregningError) {
			setAktivBeregning(cloneBeregningParams(pendingBeregning))
		}
	}, [isBeregningLoading, pendingBeregning, beregningError])

	return (
		<FormProvider {...form}>
			<BeregningContext.Provider
				value={{
					form,
					aktivBeregning,
					isDirty,
					fnr,
					enhetsid,
					person,
					beregning,
					isBeregningLoading,
					beregningError,
					vedtak,
					initialInntektAar,
					initialInntekt,
					omstillingsstoenad,
					erApoteker: erApoteker ?? null,
					submitBeregning,
					retryBeregning,
					resetForm,
				}}
			>
				{children}
			</BeregningContext.Provider>
		</FormProvider>
	)
}

export function useBeregningContext() {
	const context = useContext(BeregningContext)
	if (!context) {
		throw new Error('useBeregningContext must be used within BeregningProvider')
	}
	return context
}
