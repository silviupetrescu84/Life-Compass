export interface Value {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  /** Small things someone could do to live this value. */
  readonly actions: readonly string[];
  /** Questions to think about when reflecting on this value; answers are kept by question ID. */
  readonly reflectionQuestions: readonly ReflectionQuestion[];
  /** Other values this one relates to; each connection is listed on both of its values. */
  readonly connections: readonly ValueConnection[];
}

export interface ReflectionQuestion {
  /** Unique across the library, such as "love-reflection-01". */
  readonly id: string;
  readonly text: string;
}

/** How two connected values relate: one strengthens the other, they add different qualities, or they can pull apart. */
export type ConnectionType = 'reinforces' | 'complements' | 'tension';

export interface ValueConnection {
  /** The ID of the connected value. */
  readonly valueId: string;
  readonly type: ConnectionType;
  /** Why the two values relate this way, in a sentence. */
  readonly explanation: string;
}

export interface ValueCategory {
  readonly name: string;
  readonly values: readonly Value[];
}
