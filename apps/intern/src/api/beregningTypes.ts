import type {
	EpsOpplysninger,
	SimuleringResponseBody,
	Sivilstatus,
	TilgangsnektAarsak,
} from '@pensjonskalkulator-frontend-monorepo/types'

export const BLOCKING_TILGANG_CODES: TilgangsnektAarsak[] = [
	'STRENGT_FORTROLIG_ADRESSE',
	'STRENGT_FORTROLIG_UTLAND',
	'FORTROLIG_ADRESSE',
]

export const NON_BLOCKING_TILGANG_CODES: TilgangsnektAarsak[] = [
	'SKJERMING',
	'HABILITET',
	'VERGEMAAL',
]

export type BakgrunnForBrukAvOpplysningerOmEPS =
	| 'SAMTYKKE_BEGGE_PARTER'
	| 'DOEDSFALL_REGISTRERT'

export type InternAfpRadio = AfpRadio | 'serviceberegning'

export interface UtenlandsOppholdFormValues {
	landkode: string
	arbeidetUtenlands: boolean | null
	fom: string
	tom: string
	brukFoedselsdato: boolean
}

export interface BeregningFormData {
	sivilstatus: Sivilstatus
	beregnMedGjenlevenderett: boolean
	bakgrunnForBrukAvOpplysningerOmEPS: BakgrunnForBrukAvOpplysningerOmEPS | null
	alderAarUttak: number | null
	alderMdUttak: number | null
	uttaksgrad: number | null
	aarligInntektVsaPensjonGradertUttak: number | null
	alderAarHeltUttak: number | null
	alderMdHeltUttak: number | null
	epsHarPensjon: boolean | null
	epsHarInntektOver2G: boolean | null
	aarligInntektFoerUttakBeloep: number | null
	harInntektVedSidenAvUttak: boolean | null
	pensjonsgivendeInntektVedSidenAvUttak: number | null
	alderAarInntektSlutter: number | null
	alderMdInntektSlutter: number | null
	pensjonsgivendeInntektVedSidenAvGradertUttak: number | null
	alderAarInntektGradertSlutter: number | null
	alderMdInntektGradertSlutter: number | null
	harHentetEPSOpplysninger: boolean
	epsOpplysninger: EpsOpplysninger | undefined
	epsAntallUtenlandsOppholdAar: number | undefined
	epsPensjonsgivendeInntektFoerDoedsDato: number | null
	epsMinstePensjonsgivendeInntektFoerDoedsfall: boolean | null
	epsMedlemAvFolketrygdenVedDoedsDato: boolean | null
	epsRegistretSomFlykting: boolean | null
	harOppholdUtenforNorge: boolean | null
	utenlandsOpphold: UtenlandsOppholdFormValues[]
	afp?: InternAfpRadio
	pensjonsgivendeInntektFremTilUttak: number | null
	pensjonsgivendeInntektForrigeAar: number | null
	inntektSisteMaanedFoerUttak: number | null
	aarsinntektSamtidigMedAfp: number | null
	endringAP?: boolean
	endringAfpPrivat?: boolean
	vedtakInfoAvdoed?: boolean
	epsTilgangNektAarsak?: TilgangsnektAarsak
}

export type BeregningParams = BeregningFormData

export interface ValidationErrors {
	sivilstatus?: string
	bakgrunnForBrukAvOpplysningerOmEPS?: string
	beregnMedGjenlevenderett?: string
	alderAarUttak?: string
	alderMdUttak?: string
	uttaksgrad?: string
	aarligInntektVsaPensjonGradertUttak?: string
	alderAarHeltUttak?: string
	alderMdHeltUttak?: string
	epsHarPensjon?: string
	epsHarInntektOver2G?: string
	aarligInntektFoerUttakBeloep?: string
	harInntektVedSidenAvUttak?: string
	pensjonsgivendeInntektVedSidenAvUttak?: string
	alderAarInntektSlutter?: string
	alderMdInntektSlutter?: string
	pensjonsgivendeInntektVedSidenAvGradertUttak?: string
	alderAarInntektGradertSlutter?: string
	alderMdInntektGradertSlutter?: string
	harHentetEPSOpplysninger?: string
	epsOpplysninger?: string
	epsAntallUtenlandsOppholdAar?: string
	epsPensjonsgivendeInntektFoerDoedsDato?: string
	epsMinstePensjonsgivendeInntektFoerDoedsfall?: string
	epsMedlemAvFolketrygdenVedDoedsDato?: string
	epsRegistretSomFlykting?: string
	epsTilgangNektAarsak?: string
	harOppholdUtenforNorge?: string
	utenlandsOpphold?: string
	afp?: string
	pensjonsgivendeInntektFremTilUttak?: string
	pensjonsgivendeInntektForrigeAar?: string
	inntektSisteMaanedFoerUttak?: string
	aarsinntektSamtidigMedAfp?: string
	endringAP?: string
	endringAfpPrivat?: string
	vedtakInfoAvdoed?: string
}

export type BeregningResult = SimuleringResponseBody & {
	livsvarigAfpIkkeInnvilget?: boolean
	livsvarigAfpBeloepFeil?: '503' | 'Response not OK'
	livsvarigAfpTpOrdningNavn?: string | null
}

export const defaultBeregningFormData: BeregningFormData = {
	sivilstatus: 'UOPPGITT',
	beregnMedGjenlevenderett: false,
	bakgrunnForBrukAvOpplysningerOmEPS: null,
	alderAarUttak: null,
	alderMdUttak: null,
	uttaksgrad: null,
	aarligInntektVsaPensjonGradertUttak: null,
	alderAarHeltUttak: null,
	alderMdHeltUttak: null,
	epsHarPensjon: null,
	epsHarInntektOver2G: null,
	aarligInntektFoerUttakBeloep: null,
	harInntektVedSidenAvUttak: null,
	pensjonsgivendeInntektVedSidenAvUttak: 0,
	alderAarInntektSlutter: null,
	alderMdInntektSlutter: null,
	pensjonsgivendeInntektVedSidenAvGradertUttak: 0,
	alderAarInntektGradertSlutter: null,
	alderMdInntektGradertSlutter: null,
	epsAntallUtenlandsOppholdAar: undefined,
	epsOpplysninger: undefined,
	epsPensjonsgivendeInntektFoerDoedsDato: null,
	epsMinstePensjonsgivendeInntektFoerDoedsfall: null,
	epsMedlemAvFolketrygdenVedDoedsDato: null,
	epsRegistretSomFlykting: false,
	harHentetEPSOpplysninger: false,
	harOppholdUtenforNorge: null,
	utenlandsOpphold: [],
	afp: undefined,
	pensjonsgivendeInntektFremTilUttak: null,
	pensjonsgivendeInntektForrigeAar: null,
	inntektSisteMaanedFoerUttak: null,
	aarsinntektSamtidigMedAfp: 0,
	endringAP: undefined,
	endringAfpPrivat: undefined,
	vedtakInfoAvdoed: undefined,
	epsTilgangNektAarsak: undefined,
}
