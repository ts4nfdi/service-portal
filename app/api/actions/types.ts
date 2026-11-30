import {PortalPublicationJsonData} from "@/app/concepts";

export type ActionResponse = {
  status: boolean,
  content: any
}

export type ContactForm = {
  title: string,
  content: string,
  email: string,
  captcha: string
}

export type NewIncubatorForm = {
  title: string,
  description: string,
  email: string,
  logo?: File,
  captcha: string
}

export type Collection = {
  "@id"?: string,
  id?: string,
  creator?: string,
  description?: string,
  label?: string,
  terminologies?: Terminology[],
  collaborators?: { username: string, orcid?: string | null, role: string }[],
  isPublic?: boolean,
  "collection:isPublic"?: boolean,
  statistics?: { created: string | [number, number, number], count: Record<string, number> }[],
}

export type Terminology = {
  label?: string,
  source?: string,
  type?: string,
  uri?: string,
  description?: string | string[] | null,
}

export type ExternalCollection = {
  id: string,
  name: string,
  text: string,
}

export type ExternalCollectionOntology = {
  ontologyId: string,
  iri: string,
  definition?: string | string[] | null,
  description?: string | string[] | null,
}

export type ExternalCollectionStatistics = {
  lastModified: string,
  numberOfClasses: number,
  numberOfProperties: number,
  numberOfIndividuals: number,
}

export type Source = {
  type?: string,
  name?: string,
  url?: string,
  searchUrl?: string,
  artefactsUrl?: string,
}

export type SourcesJson = {
  [key: string]: {
    type: string,
    name: string,
    url: string,
    description: string,
    contactUrl: string,
    title: string,
    logo: string,
    logo_background_color: string,
    homepage: string,
    logoW?: number,
    logoH?: number
  }
}

export type ZenodoPublication = {
  doi?: string,
  doi_url?: string,
  title?: string,
  metadata?: {
    description?: string,
    resource_type: {
      title: string
    }
  },
  created?: string
}

export type PublicationActionResp ={
  publications?: PortalPublicationJsonData[],
  total?: number,
  failed?: boolean
}
