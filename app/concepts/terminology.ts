import { Terminology } from "../api/actions/types";

export function toDescriptionParagraphs(value?: string | string[] | null): string[] {
  return (Array.isArray(value) ? value : [value ?? ""]).map(paragraph => paragraph.trim()).filter(Boolean);
}

export type PortalTerminologyJsonData = {
  label: string,
  source: string,
  type: string,
  uri: string,
  description?: string[],
}

export type PortalOntologyOption = {
  ontologyId: string,
  providerId: string,
  description: string | string[],
  uri: string,
}

export class PortalTerminology {
  private _label: string;
  private _source: string;
  private _type: string;
  private _uri: string;
  private _description: string[];

  constructor(terminology: Terminology = {}) {
    this._label = terminology.label ?? "";
    this._source = terminology.source ?? "";
    this._type = terminology.type ?? "";
    this._uri = terminology.uri ?? "";
    this._description = toDescriptionParagraphs(terminology.description);
  }

  get label() {
    return this._label;
  }

  get source() {
    return this._source;
  }

  get type() {
    return this._type;
  }

  get uri() {
    return this._uri;
  }

  get description() {
    return this._description;
  }

  set label(value: string) {
    this._label = value;
  }

  set source(value: string) {
    this._source = value;
  }

  set uri(value: string) {
    this._uri = value;
  }

  set type(value: string) {
    this._type = value;
  }

  toJson(): PortalTerminologyJsonData {
    return {
      label: this.label,
      uri: this.uri,
      source: this.source,
      type: this.type,
      description: this.description,
    };
  }


  static toObject(data: PortalTerminologyJsonData): PortalTerminology {
    let t = new PortalTerminology();
    t.type = data.type;
    t.label = data.label;
    t.source = data.source;
    t.uri = data.uri;
    t._description = toDescriptionParagraphs(data.description);
    return t;
  }

}
