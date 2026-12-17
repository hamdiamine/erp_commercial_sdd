
/**
 * Client
**/

import * as runtime from './runtime/library.js';
import $Types = runtime.Types // general types
import $Public = runtime.Types.Public
import $Utils = runtime.Types.Utils
import $Extensions = runtime.Types.Extensions
import $Result = runtime.Types.Result

export type PrismaPromise<T> = $Public.PrismaPromise<T>


/**
 * Model GeneralParameter
 * 
 */
export type GeneralParameter = $Result.DefaultSelection<Prisma.$GeneralParameterPayload>
/**
 * Model VocabularyType
 * 
 */
export type VocabularyType = $Result.DefaultSelection<Prisma.$VocabularyTypePayload>
/**
 * Model Vocabulary
 * 
 */
export type Vocabulary = $Result.DefaultSelection<Prisma.$VocabularyPayload>
/**
 * Model VocabularyHierarchy
 * 
 */
export type VocabularyHierarchy = $Result.DefaultSelection<Prisma.$VocabularyHierarchyPayload>
/**
 * Model SectorZone
 * 
 */
export type SectorZone = $Result.DefaultSelection<Prisma.$SectorZonePayload>

/**
 * Enums
 */
export namespace $Enums {
  export const ActiveStatus: {
  ACTIF: 'ACTIF',
  INACTIF: 'INACTIF'
};

export type ActiveStatus = (typeof ActiveStatus)[keyof typeof ActiveStatus]


export const GeneralParameterValueType: {
  STRING: 'STRING',
  INTEGER: 'INTEGER',
  DECIMAL_MILLIMES: 'DECIMAL_MILLIMES',
  PERCENT: 'PERCENT',
  BOOLEAN: 'BOOLEAN'
};

export type GeneralParameterValueType = (typeof GeneralParameterValueType)[keyof typeof GeneralParameterValueType]

}

export type ActiveStatus = $Enums.ActiveStatus

export const ActiveStatus: typeof $Enums.ActiveStatus

export type GeneralParameterValueType = $Enums.GeneralParameterValueType

export const GeneralParameterValueType: typeof $Enums.GeneralParameterValueType

/**
 * ##  Prisma Client ʲˢ
 *
 * Type-safe database client for TypeScript & Node.js
 * @example
 * ```
 * const prisma = new PrismaClient()
 * // Fetch zero or more GeneralParameters
 * const generalParameters = await prisma.generalParameter.findMany()
 * ```
 *
 *
 * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client).
 */
export class PrismaClient<
  ClientOptions extends Prisma.PrismaClientOptions = Prisma.PrismaClientOptions,
  const U = 'log' extends keyof ClientOptions ? ClientOptions['log'] extends Array<Prisma.LogLevel | Prisma.LogDefinition> ? Prisma.GetEvents<ClientOptions['log']> : never : never,
  ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs
> {
  [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['other'] }

    /**
   * ##  Prisma Client ʲˢ
   *
   * Type-safe database client for TypeScript & Node.js
   * @example
   * ```
   * const prisma = new PrismaClient()
   * // Fetch zero or more GeneralParameters
   * const generalParameters = await prisma.generalParameter.findMany()
   * ```
   *
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client).
   */

  constructor(optionsArg ?: Prisma.Subset<ClientOptions, Prisma.PrismaClientOptions>);
  $on<V extends U>(eventType: V, callback: (event: V extends 'query' ? Prisma.QueryEvent : Prisma.LogEvent) => void): PrismaClient;

  /**
   * Connect with the database
   */
  $connect(): $Utils.JsPromise<void>;

  /**
   * Disconnect from the database
   */
  $disconnect(): $Utils.JsPromise<void>;

/**
   * Executes a prepared raw query and returns the number of affected rows.
   * @example
   * ```
   * const result = await prisma.$executeRaw`UPDATE User SET cool = ${true} WHERE email = ${'user@email.com'};`
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $executeRaw<T = unknown>(query: TemplateStringsArray | Prisma.Sql, ...values: any[]): Prisma.PrismaPromise<number>;

  /**
   * Executes a raw query and returns the number of affected rows.
   * Susceptible to SQL injections, see documentation.
   * @example
   * ```
   * const result = await prisma.$executeRawUnsafe('UPDATE User SET cool = $1 WHERE email = $2 ;', true, 'user@email.com')
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $executeRawUnsafe<T = unknown>(query: string, ...values: any[]): Prisma.PrismaPromise<number>;

  /**
   * Performs a prepared raw query and returns the `SELECT` data.
   * @example
   * ```
   * const result = await prisma.$queryRaw`SELECT * FROM User WHERE id = ${1} OR email = ${'user@email.com'};`
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $queryRaw<T = unknown>(query: TemplateStringsArray | Prisma.Sql, ...values: any[]): Prisma.PrismaPromise<T>;

  /**
   * Performs a raw query and returns the `SELECT` data.
   * Susceptible to SQL injections, see documentation.
   * @example
   * ```
   * const result = await prisma.$queryRawUnsafe('SELECT * FROM User WHERE id = $1 OR email = $2;', 1, 'user@email.com')
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $queryRawUnsafe<T = unknown>(query: string, ...values: any[]): Prisma.PrismaPromise<T>;


  /**
   * Allows the running of a sequence of read/write operations that are guaranteed to either succeed or fail as a whole.
   * @example
   * ```
   * const [george, bob, alice] = await prisma.$transaction([
   *   prisma.user.create({ data: { name: 'George' } }),
   *   prisma.user.create({ data: { name: 'Bob' } }),
   *   prisma.user.create({ data: { name: 'Alice' } }),
   * ])
   * ```
   * 
   * Read more in our [docs](https://www.prisma.io/docs/concepts/components/prisma-client/transactions).
   */
  $transaction<P extends Prisma.PrismaPromise<any>[]>(arg: [...P], options?: { isolationLevel?: Prisma.TransactionIsolationLevel }): $Utils.JsPromise<runtime.Types.Utils.UnwrapTuple<P>>

  $transaction<R>(fn: (prisma: Omit<PrismaClient, runtime.ITXClientDenyList>) => $Utils.JsPromise<R>, options?: { maxWait?: number, timeout?: number, isolationLevel?: Prisma.TransactionIsolationLevel }): $Utils.JsPromise<R>


  $extends: $Extensions.ExtendsHook<"extends", Prisma.TypeMapCb<ClientOptions>, ExtArgs, $Utils.Call<Prisma.TypeMapCb<ClientOptions>, {
    extArgs: ExtArgs
  }>>

      /**
   * `prisma.generalParameter`: Exposes CRUD operations for the **GeneralParameter** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more GeneralParameters
    * const generalParameters = await prisma.generalParameter.findMany()
    * ```
    */
  get generalParameter(): Prisma.GeneralParameterDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.vocabularyType`: Exposes CRUD operations for the **VocabularyType** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more VocabularyTypes
    * const vocabularyTypes = await prisma.vocabularyType.findMany()
    * ```
    */
  get vocabularyType(): Prisma.VocabularyTypeDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.vocabulary`: Exposes CRUD operations for the **Vocabulary** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more Vocabularies
    * const vocabularies = await prisma.vocabulary.findMany()
    * ```
    */
  get vocabulary(): Prisma.VocabularyDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.vocabularyHierarchy`: Exposes CRUD operations for the **VocabularyHierarchy** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more VocabularyHierarchies
    * const vocabularyHierarchies = await prisma.vocabularyHierarchy.findMany()
    * ```
    */
  get vocabularyHierarchy(): Prisma.VocabularyHierarchyDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.sectorZone`: Exposes CRUD operations for the **SectorZone** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more SectorZones
    * const sectorZones = await prisma.sectorZone.findMany()
    * ```
    */
  get sectorZone(): Prisma.SectorZoneDelegate<ExtArgs, ClientOptions>;
}

export namespace Prisma {
  export import DMMF = runtime.DMMF

  export type PrismaPromise<T> = $Public.PrismaPromise<T>

  /**
   * Validator
   */
  export import validator = runtime.Public.validator

  /**
   * Prisma Errors
   */
  export import PrismaClientKnownRequestError = runtime.PrismaClientKnownRequestError
  export import PrismaClientUnknownRequestError = runtime.PrismaClientUnknownRequestError
  export import PrismaClientRustPanicError = runtime.PrismaClientRustPanicError
  export import PrismaClientInitializationError = runtime.PrismaClientInitializationError
  export import PrismaClientValidationError = runtime.PrismaClientValidationError

  /**
   * Re-export of sql-template-tag
   */
  export import sql = runtime.sqltag
  export import empty = runtime.empty
  export import join = runtime.join
  export import raw = runtime.raw
  export import Sql = runtime.Sql



  /**
   * Decimal.js
   */
  export import Decimal = runtime.Decimal

  export type DecimalJsLike = runtime.DecimalJsLike

  /**
   * Metrics
   */
  export type Metrics = runtime.Metrics
  export type Metric<T> = runtime.Metric<T>
  export type MetricHistogram = runtime.MetricHistogram
  export type MetricHistogramBucket = runtime.MetricHistogramBucket

  /**
  * Extensions
  */
  export import Extension = $Extensions.UserArgs
  export import getExtensionContext = runtime.Extensions.getExtensionContext
  export import Args = $Public.Args
  export import Payload = $Public.Payload
  export import Result = $Public.Result
  export import Exact = $Public.Exact

  /**
   * Prisma Client JS version: 6.19.3
   * Query Engine version: c2990dca591cba766e3b7ef5d9e8a84796e47ab7
   */
  export type PrismaVersion = {
    client: string
  }

  export const prismaVersion: PrismaVersion

  /**
   * Utility Types
   */


  export import Bytes = runtime.Bytes
  export import JsonObject = runtime.JsonObject
  export import JsonArray = runtime.JsonArray
  export import JsonValue = runtime.JsonValue
  export import InputJsonObject = runtime.InputJsonObject
  export import InputJsonArray = runtime.InputJsonArray
  export import InputJsonValue = runtime.InputJsonValue

  /**
   * Types of the values used to represent different kinds of `null` values when working with JSON fields.
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  namespace NullTypes {
    /**
    * Type of `Prisma.DbNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.DbNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class DbNull {
      private DbNull: never
      private constructor()
    }

    /**
    * Type of `Prisma.JsonNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.JsonNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class JsonNull {
      private JsonNull: never
      private constructor()
    }

    /**
    * Type of `Prisma.AnyNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.AnyNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class AnyNull {
      private AnyNull: never
      private constructor()
    }
  }

  /**
   * Helper for filtering JSON entries that have `null` on the database (empty on the db)
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const DbNull: NullTypes.DbNull

  /**
   * Helper for filtering JSON entries that have JSON `null` values (not empty on the db)
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const JsonNull: NullTypes.JsonNull

  /**
   * Helper for filtering JSON entries that are `Prisma.DbNull` or `Prisma.JsonNull`
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const AnyNull: NullTypes.AnyNull

  type SelectAndInclude = {
    select: any
    include: any
  }

  type SelectAndOmit = {
    select: any
    omit: any
  }

  /**
   * Get the type of the value, that the Promise holds.
   */
  export type PromiseType<T extends PromiseLike<any>> = T extends PromiseLike<infer U> ? U : T;

  /**
   * Get the return type of a function which returns a Promise.
   */
  export type PromiseReturnType<T extends (...args: any) => $Utils.JsPromise<any>> = PromiseType<ReturnType<T>>

  /**
   * From T, pick a set of properties whose keys are in the union K
   */
  type Prisma__Pick<T, K extends keyof T> = {
      [P in K]: T[P];
  };


  export type Enumerable<T> = T | Array<T>;

  export type RequiredKeys<T> = {
    [K in keyof T]-?: {} extends Prisma__Pick<T, K> ? never : K
  }[keyof T]

  export type TruthyKeys<T> = keyof {
    [K in keyof T as T[K] extends false | undefined | null ? never : K]: K
  }

  export type TrueKeys<T> = TruthyKeys<Prisma__Pick<T, RequiredKeys<T>>>

  /**
   * Subset
   * @desc From `T` pick properties that exist in `U`. Simple version of Intersection
   */
  export type Subset<T, U> = {
    [key in keyof T]: key extends keyof U ? T[key] : never;
  };

  /**
   * SelectSubset
   * @desc From `T` pick properties that exist in `U`. Simple version of Intersection.
   * Additionally, it validates, if both select and include are present. If the case, it errors.
   */
  export type SelectSubset<T, U> = {
    [key in keyof T]: key extends keyof U ? T[key] : never
  } &
    (T extends SelectAndInclude
      ? 'Please either choose `select` or `include`.'
      : T extends SelectAndOmit
        ? 'Please either choose `select` or `omit`.'
        : {})

  /**
   * Subset + Intersection
   * @desc From `T` pick properties that exist in `U` and intersect `K`
   */
  export type SubsetIntersection<T, U, K> = {
    [key in keyof T]: key extends keyof U ? T[key] : never
  } &
    K

  type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: never };

  /**
   * XOR is needed to have a real mutually exclusive union type
   * https://stackoverflow.com/questions/42123407/does-typescript-support-mutually-exclusive-types
   */
  type XOR<T, U> =
    T extends object ?
    U extends object ?
      (Without<T, U> & U) | (Without<U, T> & T)
    : U : T


  /**
   * Is T a Record?
   */
  type IsObject<T extends any> = T extends Array<any>
  ? False
  : T extends Date
  ? False
  : T extends Uint8Array
  ? False
  : T extends BigInt
  ? False
  : T extends object
  ? True
  : False


  /**
   * If it's T[], return T
   */
  export type UnEnumerate<T extends unknown> = T extends Array<infer U> ? U : T

  /**
   * From ts-toolbelt
   */

  type __Either<O extends object, K extends Key> = Omit<O, K> &
    {
      // Merge all but K
      [P in K]: Prisma__Pick<O, P & keyof O> // With K possibilities
    }[K]

  type EitherStrict<O extends object, K extends Key> = Strict<__Either<O, K>>

  type EitherLoose<O extends object, K extends Key> = ComputeRaw<__Either<O, K>>

  type _Either<
    O extends object,
    K extends Key,
    strict extends Boolean
  > = {
    1: EitherStrict<O, K>
    0: EitherLoose<O, K>
  }[strict]

  type Either<
    O extends object,
    K extends Key,
    strict extends Boolean = 1
  > = O extends unknown ? _Either<O, K, strict> : never

  export type Union = any

  type PatchUndefined<O extends object, O1 extends object> = {
    [K in keyof O]: O[K] extends undefined ? At<O1, K> : O[K]
  } & {}

  /** Helper Types for "Merge" **/
  export type IntersectOf<U extends Union> = (
    U extends unknown ? (k: U) => void : never
  ) extends (k: infer I) => void
    ? I
    : never

  export type Overwrite<O extends object, O1 extends object> = {
      [K in keyof O]: K extends keyof O1 ? O1[K] : O[K];
  } & {};

  type _Merge<U extends object> = IntersectOf<Overwrite<U, {
      [K in keyof U]-?: At<U, K>;
  }>>;

  type Key = string | number | symbol;
  type AtBasic<O extends object, K extends Key> = K extends keyof O ? O[K] : never;
  type AtStrict<O extends object, K extends Key> = O[K & keyof O];
  type AtLoose<O extends object, K extends Key> = O extends unknown ? AtStrict<O, K> : never;
  export type At<O extends object, K extends Key, strict extends Boolean = 1> = {
      1: AtStrict<O, K>;
      0: AtLoose<O, K>;
  }[strict];

  export type ComputeRaw<A extends any> = A extends Function ? A : {
    [K in keyof A]: A[K];
  } & {};

  export type OptionalFlat<O> = {
    [K in keyof O]?: O[K];
  } & {};

  type _Record<K extends keyof any, T> = {
    [P in K]: T;
  };

  // cause typescript not to expand types and preserve names
  type NoExpand<T> = T extends unknown ? T : never;

  // this type assumes the passed object is entirely optional
  type AtLeast<O extends object, K extends string> = NoExpand<
    O extends unknown
    ? | (K extends keyof O ? { [P in K]: O[P] } & O : O)
      | {[P in keyof O as P extends K ? P : never]-?: O[P]} & O
    : never>;

  type _Strict<U, _U = U> = U extends unknown ? U & OptionalFlat<_Record<Exclude<Keys<_U>, keyof U>, never>> : never;

  export type Strict<U extends object> = ComputeRaw<_Strict<U>>;
  /** End Helper Types for "Merge" **/

  export type Merge<U extends object> = ComputeRaw<_Merge<Strict<U>>>;

  /**
  A [[Boolean]]
  */
  export type Boolean = True | False

  // /**
  // 1
  // */
  export type True = 1

  /**
  0
  */
  export type False = 0

  export type Not<B extends Boolean> = {
    0: 1
    1: 0
  }[B]

  export type Extends<A1 extends any, A2 extends any> = [A1] extends [never]
    ? 0 // anything `never` is false
    : A1 extends A2
    ? 1
    : 0

  export type Has<U extends Union, U1 extends Union> = Not<
    Extends<Exclude<U1, U>, U1>
  >

  export type Or<B1 extends Boolean, B2 extends Boolean> = {
    0: {
      0: 0
      1: 1
    }
    1: {
      0: 1
      1: 1
    }
  }[B1][B2]

  export type Keys<U extends Union> = U extends unknown ? keyof U : never

  type Cast<A, B> = A extends B ? A : B;

  export const type: unique symbol;



  /**
   * Used by group by
   */

  export type GetScalarType<T, O> = O extends object ? {
    [P in keyof T]: P extends keyof O
      ? O[P]
      : never
  } : never

  type FieldPaths<
    T,
    U = Omit<T, '_avg' | '_sum' | '_count' | '_min' | '_max'>
  > = IsObject<T> extends True ? U : T

  type GetHavingFields<T> = {
    [K in keyof T]: Or<
      Or<Extends<'OR', K>, Extends<'AND', K>>,
      Extends<'NOT', K>
    > extends True
      ? // infer is only needed to not hit TS limit
        // based on the brilliant idea of Pierre-Antoine Mills
        // https://github.com/microsoft/TypeScript/issues/30188#issuecomment-478938437
        T[K] extends infer TK
        ? GetHavingFields<UnEnumerate<TK> extends object ? Merge<UnEnumerate<TK>> : never>
        : never
      : {} extends FieldPaths<T[K]>
      ? never
      : K
  }[keyof T]

  /**
   * Convert tuple to union
   */
  type _TupleToUnion<T> = T extends (infer E)[] ? E : never
  type TupleToUnion<K extends readonly any[]> = _TupleToUnion<K>
  type MaybeTupleToUnion<T> = T extends any[] ? TupleToUnion<T> : T

  /**
   * Like `Pick`, but additionally can also accept an array of keys
   */
  type PickEnumerable<T, K extends Enumerable<keyof T> | keyof T> = Prisma__Pick<T, MaybeTupleToUnion<K>>

  /**
   * Exclude all keys with underscores
   */
  type ExcludeUnderscoreKeys<T extends string> = T extends `_${string}` ? never : T


  export type FieldRef<Model, FieldType> = runtime.FieldRef<Model, FieldType>

  type FieldRefInputType<Model, FieldType> = Model extends never ? never : FieldRef<Model, FieldType>


  export const ModelName: {
    GeneralParameter: 'GeneralParameter',
    VocabularyType: 'VocabularyType',
    Vocabulary: 'Vocabulary',
    VocabularyHierarchy: 'VocabularyHierarchy',
    SectorZone: 'SectorZone'
  };

  export type ModelName = (typeof ModelName)[keyof typeof ModelName]


  export type Datasources = {
    db?: Datasource
  }

  interface TypeMapCb<ClientOptions = {}> extends $Utils.Fn<{extArgs: $Extensions.InternalArgs }, $Utils.Record<string, any>> {
    returns: Prisma.TypeMap<this['params']['extArgs'], ClientOptions extends { omit: infer OmitOptions } ? OmitOptions : {}>
  }

  export type TypeMap<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> = {
    globalOmitOptions: {
      omit: GlobalOmitOptions
    }
    meta: {
      modelProps: "generalParameter" | "vocabularyType" | "vocabulary" | "vocabularyHierarchy" | "sectorZone"
      txIsolationLevel: Prisma.TransactionIsolationLevel
    }
    model: {
      GeneralParameter: {
        payload: Prisma.$GeneralParameterPayload<ExtArgs>
        fields: Prisma.GeneralParameterFieldRefs
        operations: {
          findUnique: {
            args: Prisma.GeneralParameterFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.GeneralParameterFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          findFirst: {
            args: Prisma.GeneralParameterFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.GeneralParameterFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          findMany: {
            args: Prisma.GeneralParameterFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>[]
          }
          create: {
            args: Prisma.GeneralParameterCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          createMany: {
            args: Prisma.GeneralParameterCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.GeneralParameterCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>[]
          }
          delete: {
            args: Prisma.GeneralParameterDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          update: {
            args: Prisma.GeneralParameterUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          deleteMany: {
            args: Prisma.GeneralParameterDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.GeneralParameterUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.GeneralParameterUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>[]
          }
          upsert: {
            args: Prisma.GeneralParameterUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$GeneralParameterPayload>
          }
          aggregate: {
            args: Prisma.GeneralParameterAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateGeneralParameter>
          }
          groupBy: {
            args: Prisma.GeneralParameterGroupByArgs<ExtArgs>
            result: $Utils.Optional<GeneralParameterGroupByOutputType>[]
          }
          count: {
            args: Prisma.GeneralParameterCountArgs<ExtArgs>
            result: $Utils.Optional<GeneralParameterCountAggregateOutputType> | number
          }
        }
      }
      VocabularyType: {
        payload: Prisma.$VocabularyTypePayload<ExtArgs>
        fields: Prisma.VocabularyTypeFieldRefs
        operations: {
          findUnique: {
            args: Prisma.VocabularyTypeFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.VocabularyTypeFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          findFirst: {
            args: Prisma.VocabularyTypeFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.VocabularyTypeFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          findMany: {
            args: Prisma.VocabularyTypeFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>[]
          }
          create: {
            args: Prisma.VocabularyTypeCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          createMany: {
            args: Prisma.VocabularyTypeCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.VocabularyTypeCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>[]
          }
          delete: {
            args: Prisma.VocabularyTypeDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          update: {
            args: Prisma.VocabularyTypeUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          deleteMany: {
            args: Prisma.VocabularyTypeDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.VocabularyTypeUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.VocabularyTypeUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>[]
          }
          upsert: {
            args: Prisma.VocabularyTypeUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyTypePayload>
          }
          aggregate: {
            args: Prisma.VocabularyTypeAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateVocabularyType>
          }
          groupBy: {
            args: Prisma.VocabularyTypeGroupByArgs<ExtArgs>
            result: $Utils.Optional<VocabularyTypeGroupByOutputType>[]
          }
          count: {
            args: Prisma.VocabularyTypeCountArgs<ExtArgs>
            result: $Utils.Optional<VocabularyTypeCountAggregateOutputType> | number
          }
        }
      }
      Vocabulary: {
        payload: Prisma.$VocabularyPayload<ExtArgs>
        fields: Prisma.VocabularyFieldRefs
        operations: {
          findUnique: {
            args: Prisma.VocabularyFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.VocabularyFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          findFirst: {
            args: Prisma.VocabularyFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.VocabularyFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          findMany: {
            args: Prisma.VocabularyFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>[]
          }
          create: {
            args: Prisma.VocabularyCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          createMany: {
            args: Prisma.VocabularyCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.VocabularyCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>[]
          }
          delete: {
            args: Prisma.VocabularyDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          update: {
            args: Prisma.VocabularyUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          deleteMany: {
            args: Prisma.VocabularyDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.VocabularyUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.VocabularyUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>[]
          }
          upsert: {
            args: Prisma.VocabularyUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyPayload>
          }
          aggregate: {
            args: Prisma.VocabularyAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateVocabulary>
          }
          groupBy: {
            args: Prisma.VocabularyGroupByArgs<ExtArgs>
            result: $Utils.Optional<VocabularyGroupByOutputType>[]
          }
          count: {
            args: Prisma.VocabularyCountArgs<ExtArgs>
            result: $Utils.Optional<VocabularyCountAggregateOutputType> | number
          }
        }
      }
      VocabularyHierarchy: {
        payload: Prisma.$VocabularyHierarchyPayload<ExtArgs>
        fields: Prisma.VocabularyHierarchyFieldRefs
        operations: {
          findUnique: {
            args: Prisma.VocabularyHierarchyFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.VocabularyHierarchyFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          findFirst: {
            args: Prisma.VocabularyHierarchyFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.VocabularyHierarchyFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          findMany: {
            args: Prisma.VocabularyHierarchyFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>[]
          }
          create: {
            args: Prisma.VocabularyHierarchyCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          createMany: {
            args: Prisma.VocabularyHierarchyCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.VocabularyHierarchyCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>[]
          }
          delete: {
            args: Prisma.VocabularyHierarchyDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          update: {
            args: Prisma.VocabularyHierarchyUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          deleteMany: {
            args: Prisma.VocabularyHierarchyDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.VocabularyHierarchyUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.VocabularyHierarchyUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>[]
          }
          upsert: {
            args: Prisma.VocabularyHierarchyUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$VocabularyHierarchyPayload>
          }
          aggregate: {
            args: Prisma.VocabularyHierarchyAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateVocabularyHierarchy>
          }
          groupBy: {
            args: Prisma.VocabularyHierarchyGroupByArgs<ExtArgs>
            result: $Utils.Optional<VocabularyHierarchyGroupByOutputType>[]
          }
          count: {
            args: Prisma.VocabularyHierarchyCountArgs<ExtArgs>
            result: $Utils.Optional<VocabularyHierarchyCountAggregateOutputType> | number
          }
        }
      }
      SectorZone: {
        payload: Prisma.$SectorZonePayload<ExtArgs>
        fields: Prisma.SectorZoneFieldRefs
        operations: {
          findUnique: {
            args: Prisma.SectorZoneFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.SectorZoneFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          findFirst: {
            args: Prisma.SectorZoneFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.SectorZoneFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          findMany: {
            args: Prisma.SectorZoneFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>[]
          }
          create: {
            args: Prisma.SectorZoneCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          createMany: {
            args: Prisma.SectorZoneCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.SectorZoneCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>[]
          }
          delete: {
            args: Prisma.SectorZoneDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          update: {
            args: Prisma.SectorZoneUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          deleteMany: {
            args: Prisma.SectorZoneDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.SectorZoneUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.SectorZoneUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>[]
          }
          upsert: {
            args: Prisma.SectorZoneUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SectorZonePayload>
          }
          aggregate: {
            args: Prisma.SectorZoneAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateSectorZone>
          }
          groupBy: {
            args: Prisma.SectorZoneGroupByArgs<ExtArgs>
            result: $Utils.Optional<SectorZoneGroupByOutputType>[]
          }
          count: {
            args: Prisma.SectorZoneCountArgs<ExtArgs>
            result: $Utils.Optional<SectorZoneCountAggregateOutputType> | number
          }
        }
      }
    }
  } & {
    other: {
      payload: any
      operations: {
        $executeRaw: {
          args: [query: TemplateStringsArray | Prisma.Sql, ...values: any[]],
          result: any
        }
        $executeRawUnsafe: {
          args: [query: string, ...values: any[]],
          result: any
        }
        $queryRaw: {
          args: [query: TemplateStringsArray | Prisma.Sql, ...values: any[]],
          result: any
        }
        $queryRawUnsafe: {
          args: [query: string, ...values: any[]],
          result: any
        }
      }
    }
  }
  export const defineExtension: $Extensions.ExtendsHook<"define", Prisma.TypeMapCb, $Extensions.DefaultArgs>
  export type DefaultPrismaClient = PrismaClient
  export type ErrorFormat = 'pretty' | 'colorless' | 'minimal'
  export interface PrismaClientOptions {
    /**
     * Overwrites the datasource url from your schema.prisma file
     */
    datasources?: Datasources
    /**
     * Overwrites the datasource url from your schema.prisma file
     */
    datasourceUrl?: string
    /**
     * @default "colorless"
     */
    errorFormat?: ErrorFormat
    /**
     * @example
     * ```
     * // Shorthand for `emit: 'stdout'`
     * log: ['query', 'info', 'warn', 'error']
     * 
     * // Emit as events only
     * log: [
     *   { emit: 'event', level: 'query' },
     *   { emit: 'event', level: 'info' },
     *   { emit: 'event', level: 'warn' }
     *   { emit: 'event', level: 'error' }
     * ]
     * 
     * / Emit as events and log to stdout
     * og: [
     *  { emit: 'stdout', level: 'query' },
     *  { emit: 'stdout', level: 'info' },
     *  { emit: 'stdout', level: 'warn' }
     *  { emit: 'stdout', level: 'error' }
     * 
     * ```
     * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/logging#the-log-option).
     */
    log?: (LogLevel | LogDefinition)[]
    /**
     * The default values for transactionOptions
     * maxWait ?= 2000
     * timeout ?= 5000
     */
    transactionOptions?: {
      maxWait?: number
      timeout?: number
      isolationLevel?: Prisma.TransactionIsolationLevel
    }
    /**
     * Instance of a Driver Adapter, e.g., like one provided by `@prisma/adapter-planetscale`
     */
    adapter?: runtime.SqlDriverAdapterFactory | null
    /**
     * Global configuration for omitting model fields by default.
     * 
     * @example
     * ```
     * const prisma = new PrismaClient({
     *   omit: {
     *     user: {
     *       password: true
     *     }
     *   }
     * })
     * ```
     */
    omit?: Prisma.GlobalOmitConfig
  }
  export type GlobalOmitConfig = {
    generalParameter?: GeneralParameterOmit
    vocabularyType?: VocabularyTypeOmit
    vocabulary?: VocabularyOmit
    vocabularyHierarchy?: VocabularyHierarchyOmit
    sectorZone?: SectorZoneOmit
  }

  /* Types for Logging */
  export type LogLevel = 'info' | 'query' | 'warn' | 'error'
  export type LogDefinition = {
    level: LogLevel
    emit: 'stdout' | 'event'
  }

  export type CheckIsLogLevel<T> = T extends LogLevel ? T : never;

  export type GetLogType<T> = CheckIsLogLevel<
    T extends LogDefinition ? T['level'] : T
  >;

  export type GetEvents<T extends any[]> = T extends Array<LogLevel | LogDefinition>
    ? GetLogType<T[number]>
    : never;

  export type QueryEvent = {
    timestamp: Date
    query: string
    params: string
    duration: number
    target: string
  }

  export type LogEvent = {
    timestamp: Date
    message: string
    target: string
  }
  /* End Types for Logging */


  export type PrismaAction =
    | 'findUnique'
    | 'findUniqueOrThrow'
    | 'findMany'
    | 'findFirst'
    | 'findFirstOrThrow'
    | 'create'
    | 'createMany'
    | 'createManyAndReturn'
    | 'update'
    | 'updateMany'
    | 'updateManyAndReturn'
    | 'upsert'
    | 'delete'
    | 'deleteMany'
    | 'executeRaw'
    | 'queryRaw'
    | 'aggregate'
    | 'count'
    | 'runCommandRaw'
    | 'findRaw'
    | 'groupBy'

  // tested in getLogLevel.test.ts
  export function getLogLevel(log: Array<LogLevel | LogDefinition>): LogLevel | undefined;

  /**
   * `PrismaClient` proxy available in interactive transactions.
   */
  export type TransactionClient = Omit<Prisma.DefaultPrismaClient, runtime.ITXClientDenyList>

  export type Datasource = {
    url?: string
  }

  /**
   * Count Types
   */


  /**
   * Count Type VocabularyTypeCountOutputType
   */

  export type VocabularyTypeCountOutputType = {
    vocabularies: number
  }

  export type VocabularyTypeCountOutputTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    vocabularies?: boolean | VocabularyTypeCountOutputTypeCountVocabulariesArgs
  }

  // Custom InputTypes
  /**
   * VocabularyTypeCountOutputType without action
   */
  export type VocabularyTypeCountOutputTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyTypeCountOutputType
     */
    select?: VocabularyTypeCountOutputTypeSelect<ExtArgs> | null
  }

  /**
   * VocabularyTypeCountOutputType without action
   */
  export type VocabularyTypeCountOutputTypeCountVocabulariesArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyWhereInput
  }


  /**
   * Count Type VocabularyCountOutputType
   */

  export type VocabularyCountOutputType = {
    child_links: number
    parent_links: number
    sectors: number
  }

  export type VocabularyCountOutputTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    child_links?: boolean | VocabularyCountOutputTypeCountChild_linksArgs
    parent_links?: boolean | VocabularyCountOutputTypeCountParent_linksArgs
    sectors?: boolean | VocabularyCountOutputTypeCountSectorsArgs
  }

  // Custom InputTypes
  /**
   * VocabularyCountOutputType without action
   */
  export type VocabularyCountOutputTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyCountOutputType
     */
    select?: VocabularyCountOutputTypeSelect<ExtArgs> | null
  }

  /**
   * VocabularyCountOutputType without action
   */
  export type VocabularyCountOutputTypeCountChild_linksArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyHierarchyWhereInput
  }

  /**
   * VocabularyCountOutputType without action
   */
  export type VocabularyCountOutputTypeCountParent_linksArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyHierarchyWhereInput
  }

  /**
   * VocabularyCountOutputType without action
   */
  export type VocabularyCountOutputTypeCountSectorsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SectorZoneWhereInput
  }


  /**
   * Count Type SectorZoneCountOutputType
   */

  export type SectorZoneCountOutputType = {
    children: number
  }

  export type SectorZoneCountOutputTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    children?: boolean | SectorZoneCountOutputTypeCountChildrenArgs
  }

  // Custom InputTypes
  /**
   * SectorZoneCountOutputType without action
   */
  export type SectorZoneCountOutputTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZoneCountOutputType
     */
    select?: SectorZoneCountOutputTypeSelect<ExtArgs> | null
  }

  /**
   * SectorZoneCountOutputType without action
   */
  export type SectorZoneCountOutputTypeCountChildrenArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SectorZoneWhereInput
  }


  /**
   * Models
   */

  /**
   * Model GeneralParameter
   */

  export type AggregateGeneralParameter = {
    _count: GeneralParameterCountAggregateOutputType | null
    _avg: GeneralParameterAvgAggregateOutputType | null
    _sum: GeneralParameterSumAggregateOutputType | null
    _min: GeneralParameterMinAggregateOutputType | null
    _max: GeneralParameterMaxAggregateOutputType | null
  }

  export type GeneralParameterAvgAggregateOutputType = {
    valeur_numerique: Decimal | null
    version_lock: number | null
  }

  export type GeneralParameterSumAggregateOutputType = {
    valeur_numerique: Decimal | null
    version_lock: number | null
  }

  export type GeneralParameterMinAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    type_valeur: $Enums.GeneralParameterValueType | null
    valeur_numerique: Decimal | null
    valeur_string: string | null
    modifiable: boolean | null
    description: string | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type GeneralParameterMaxAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    type_valeur: $Enums.GeneralParameterValueType | null
    valeur_numerique: Decimal | null
    valeur_string: string | null
    modifiable: boolean | null
    description: string | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type GeneralParameterCountAggregateOutputType = {
    id: number
    tenant_id: number
    code: number
    libelle_fr: number
    libelle_ar: number
    type_valeur: number
    valeur_numerique: number
    valeur_string: number
    modifiable: number
    description: number
    created_at: number
    created_by: number
    updated_at: number
    updated_by: number
    version_lock: number
    _all: number
  }


  export type GeneralParameterAvgAggregateInputType = {
    valeur_numerique?: true
    version_lock?: true
  }

  export type GeneralParameterSumAggregateInputType = {
    valeur_numerique?: true
    version_lock?: true
  }

  export type GeneralParameterMinAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_valeur?: true
    valeur_numerique?: true
    valeur_string?: true
    modifiable?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type GeneralParameterMaxAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_valeur?: true
    valeur_numerique?: true
    valeur_string?: true
    modifiable?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type GeneralParameterCountAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_valeur?: true
    valeur_numerique?: true
    valeur_string?: true
    modifiable?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
    _all?: true
  }

  export type GeneralParameterAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which GeneralParameter to aggregate.
     */
    where?: GeneralParameterWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of GeneralParameters to fetch.
     */
    orderBy?: GeneralParameterOrderByWithRelationInput | GeneralParameterOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: GeneralParameterWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` GeneralParameters from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` GeneralParameters.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned GeneralParameters
    **/
    _count?: true | GeneralParameterCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to average
    **/
    _avg?: GeneralParameterAvgAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to sum
    **/
    _sum?: GeneralParameterSumAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: GeneralParameterMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: GeneralParameterMaxAggregateInputType
  }

  export type GetGeneralParameterAggregateType<T extends GeneralParameterAggregateArgs> = {
        [P in keyof T & keyof AggregateGeneralParameter]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateGeneralParameter[P]>
      : GetScalarType<T[P], AggregateGeneralParameter[P]>
  }




  export type GeneralParameterGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: GeneralParameterWhereInput
    orderBy?: GeneralParameterOrderByWithAggregationInput | GeneralParameterOrderByWithAggregationInput[]
    by: GeneralParameterScalarFieldEnum[] | GeneralParameterScalarFieldEnum
    having?: GeneralParameterScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: GeneralParameterCountAggregateInputType | true
    _avg?: GeneralParameterAvgAggregateInputType
    _sum?: GeneralParameterSumAggregateInputType
    _min?: GeneralParameterMinAggregateInputType
    _max?: GeneralParameterMaxAggregateInputType
  }

  export type GeneralParameterGroupByOutputType = {
    id: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar: string | null
    type_valeur: $Enums.GeneralParameterValueType
    valeur_numerique: Decimal | null
    valeur_string: string | null
    modifiable: boolean
    description: string | null
    created_at: Date
    created_by: string
    updated_at: Date
    updated_by: string
    version_lock: number
    _count: GeneralParameterCountAggregateOutputType | null
    _avg: GeneralParameterAvgAggregateOutputType | null
    _sum: GeneralParameterSumAggregateOutputType | null
    _min: GeneralParameterMinAggregateOutputType | null
    _max: GeneralParameterMaxAggregateOutputType | null
  }

  type GetGeneralParameterGroupByPayload<T extends GeneralParameterGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<GeneralParameterGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof GeneralParameterGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], GeneralParameterGroupByOutputType[P]>
            : GetScalarType<T[P], GeneralParameterGroupByOutputType[P]>
        }
      >
    >


  export type GeneralParameterSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_valeur?: boolean
    valeur_numerique?: boolean
    valeur_string?: boolean
    modifiable?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }, ExtArgs["result"]["generalParameter"]>

  export type GeneralParameterSelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_valeur?: boolean
    valeur_numerique?: boolean
    valeur_string?: boolean
    modifiable?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }, ExtArgs["result"]["generalParameter"]>

  export type GeneralParameterSelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_valeur?: boolean
    valeur_numerique?: boolean
    valeur_string?: boolean
    modifiable?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }, ExtArgs["result"]["generalParameter"]>

  export type GeneralParameterSelectScalar = {
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_valeur?: boolean
    valeur_numerique?: boolean
    valeur_string?: boolean
    modifiable?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }

  export type GeneralParameterOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "tenant_id" | "code" | "libelle_fr" | "libelle_ar" | "type_valeur" | "valeur_numerique" | "valeur_string" | "modifiable" | "description" | "created_at" | "created_by" | "updated_at" | "updated_by" | "version_lock", ExtArgs["result"]["generalParameter"]>

  export type $GeneralParameterPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "GeneralParameter"
    objects: {}
    scalars: $Extensions.GetPayloadResult<{
      id: string
      tenant_id: string
      code: string
      libelle_fr: string
      libelle_ar: string | null
      type_valeur: $Enums.GeneralParameterValueType
      valeur_numerique: Prisma.Decimal | null
      valeur_string: string | null
      modifiable: boolean
      description: string | null
      created_at: Date
      created_by: string
      updated_at: Date
      updated_by: string
      version_lock: number
    }, ExtArgs["result"]["generalParameter"]>
    composites: {}
  }

  type GeneralParameterGetPayload<S extends boolean | null | undefined | GeneralParameterDefaultArgs> = $Result.GetResult<Prisma.$GeneralParameterPayload, S>

  type GeneralParameterCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<GeneralParameterFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: GeneralParameterCountAggregateInputType | true
    }

  export interface GeneralParameterDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['GeneralParameter'], meta: { name: 'GeneralParameter' } }
    /**
     * Find zero or one GeneralParameter that matches the filter.
     * @param {GeneralParameterFindUniqueArgs} args - Arguments to find a GeneralParameter
     * @example
     * // Get one GeneralParameter
     * const generalParameter = await prisma.generalParameter.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends GeneralParameterFindUniqueArgs>(args: SelectSubset<T, GeneralParameterFindUniqueArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one GeneralParameter that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {GeneralParameterFindUniqueOrThrowArgs} args - Arguments to find a GeneralParameter
     * @example
     * // Get one GeneralParameter
     * const generalParameter = await prisma.generalParameter.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends GeneralParameterFindUniqueOrThrowArgs>(args: SelectSubset<T, GeneralParameterFindUniqueOrThrowArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first GeneralParameter that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterFindFirstArgs} args - Arguments to find a GeneralParameter
     * @example
     * // Get one GeneralParameter
     * const generalParameter = await prisma.generalParameter.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends GeneralParameterFindFirstArgs>(args?: SelectSubset<T, GeneralParameterFindFirstArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first GeneralParameter that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterFindFirstOrThrowArgs} args - Arguments to find a GeneralParameter
     * @example
     * // Get one GeneralParameter
     * const generalParameter = await prisma.generalParameter.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends GeneralParameterFindFirstOrThrowArgs>(args?: SelectSubset<T, GeneralParameterFindFirstOrThrowArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more GeneralParameters that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all GeneralParameters
     * const generalParameters = await prisma.generalParameter.findMany()
     * 
     * // Get first 10 GeneralParameters
     * const generalParameters = await prisma.generalParameter.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const generalParameterWithIdOnly = await prisma.generalParameter.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends GeneralParameterFindManyArgs>(args?: SelectSubset<T, GeneralParameterFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a GeneralParameter.
     * @param {GeneralParameterCreateArgs} args - Arguments to create a GeneralParameter.
     * @example
     * // Create one GeneralParameter
     * const GeneralParameter = await prisma.generalParameter.create({
     *   data: {
     *     // ... data to create a GeneralParameter
     *   }
     * })
     * 
     */
    create<T extends GeneralParameterCreateArgs>(args: SelectSubset<T, GeneralParameterCreateArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many GeneralParameters.
     * @param {GeneralParameterCreateManyArgs} args - Arguments to create many GeneralParameters.
     * @example
     * // Create many GeneralParameters
     * const generalParameter = await prisma.generalParameter.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends GeneralParameterCreateManyArgs>(args?: SelectSubset<T, GeneralParameterCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many GeneralParameters and returns the data saved in the database.
     * @param {GeneralParameterCreateManyAndReturnArgs} args - Arguments to create many GeneralParameters.
     * @example
     * // Create many GeneralParameters
     * const generalParameter = await prisma.generalParameter.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many GeneralParameters and only return the `id`
     * const generalParameterWithIdOnly = await prisma.generalParameter.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends GeneralParameterCreateManyAndReturnArgs>(args?: SelectSubset<T, GeneralParameterCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a GeneralParameter.
     * @param {GeneralParameterDeleteArgs} args - Arguments to delete one GeneralParameter.
     * @example
     * // Delete one GeneralParameter
     * const GeneralParameter = await prisma.generalParameter.delete({
     *   where: {
     *     // ... filter to delete one GeneralParameter
     *   }
     * })
     * 
     */
    delete<T extends GeneralParameterDeleteArgs>(args: SelectSubset<T, GeneralParameterDeleteArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one GeneralParameter.
     * @param {GeneralParameterUpdateArgs} args - Arguments to update one GeneralParameter.
     * @example
     * // Update one GeneralParameter
     * const generalParameter = await prisma.generalParameter.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends GeneralParameterUpdateArgs>(args: SelectSubset<T, GeneralParameterUpdateArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more GeneralParameters.
     * @param {GeneralParameterDeleteManyArgs} args - Arguments to filter GeneralParameters to delete.
     * @example
     * // Delete a few GeneralParameters
     * const { count } = await prisma.generalParameter.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends GeneralParameterDeleteManyArgs>(args?: SelectSubset<T, GeneralParameterDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more GeneralParameters.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many GeneralParameters
     * const generalParameter = await prisma.generalParameter.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends GeneralParameterUpdateManyArgs>(args: SelectSubset<T, GeneralParameterUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more GeneralParameters and returns the data updated in the database.
     * @param {GeneralParameterUpdateManyAndReturnArgs} args - Arguments to update many GeneralParameters.
     * @example
     * // Update many GeneralParameters
     * const generalParameter = await prisma.generalParameter.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more GeneralParameters and only return the `id`
     * const generalParameterWithIdOnly = await prisma.generalParameter.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends GeneralParameterUpdateManyAndReturnArgs>(args: SelectSubset<T, GeneralParameterUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one GeneralParameter.
     * @param {GeneralParameterUpsertArgs} args - Arguments to update or create a GeneralParameter.
     * @example
     * // Update or create a GeneralParameter
     * const generalParameter = await prisma.generalParameter.upsert({
     *   create: {
     *     // ... data to create a GeneralParameter
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the GeneralParameter we want to update
     *   }
     * })
     */
    upsert<T extends GeneralParameterUpsertArgs>(args: SelectSubset<T, GeneralParameterUpsertArgs<ExtArgs>>): Prisma__GeneralParameterClient<$Result.GetResult<Prisma.$GeneralParameterPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of GeneralParameters.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterCountArgs} args - Arguments to filter GeneralParameters to count.
     * @example
     * // Count the number of GeneralParameters
     * const count = await prisma.generalParameter.count({
     *   where: {
     *     // ... the filter for the GeneralParameters we want to count
     *   }
     * })
    **/
    count<T extends GeneralParameterCountArgs>(
      args?: Subset<T, GeneralParameterCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], GeneralParameterCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a GeneralParameter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends GeneralParameterAggregateArgs>(args: Subset<T, GeneralParameterAggregateArgs>): Prisma.PrismaPromise<GetGeneralParameterAggregateType<T>>

    /**
     * Group by GeneralParameter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {GeneralParameterGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends GeneralParameterGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: GeneralParameterGroupByArgs['orderBy'] }
        : { orderBy?: GeneralParameterGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, GeneralParameterGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetGeneralParameterGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the GeneralParameter model
   */
  readonly fields: GeneralParameterFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for GeneralParameter.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__GeneralParameterClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the GeneralParameter model
   */
  interface GeneralParameterFieldRefs {
    readonly id: FieldRef<"GeneralParameter", 'String'>
    readonly tenant_id: FieldRef<"GeneralParameter", 'String'>
    readonly code: FieldRef<"GeneralParameter", 'String'>
    readonly libelle_fr: FieldRef<"GeneralParameter", 'String'>
    readonly libelle_ar: FieldRef<"GeneralParameter", 'String'>
    readonly type_valeur: FieldRef<"GeneralParameter", 'GeneralParameterValueType'>
    readonly valeur_numerique: FieldRef<"GeneralParameter", 'Decimal'>
    readonly valeur_string: FieldRef<"GeneralParameter", 'String'>
    readonly modifiable: FieldRef<"GeneralParameter", 'Boolean'>
    readonly description: FieldRef<"GeneralParameter", 'String'>
    readonly created_at: FieldRef<"GeneralParameter", 'DateTime'>
    readonly created_by: FieldRef<"GeneralParameter", 'String'>
    readonly updated_at: FieldRef<"GeneralParameter", 'DateTime'>
    readonly updated_by: FieldRef<"GeneralParameter", 'String'>
    readonly version_lock: FieldRef<"GeneralParameter", 'Int'>
  }
    

  // Custom InputTypes
  /**
   * GeneralParameter findUnique
   */
  export type GeneralParameterFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter, which GeneralParameter to fetch.
     */
    where: GeneralParameterWhereUniqueInput
  }

  /**
   * GeneralParameter findUniqueOrThrow
   */
  export type GeneralParameterFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter, which GeneralParameter to fetch.
     */
    where: GeneralParameterWhereUniqueInput
  }

  /**
   * GeneralParameter findFirst
   */
  export type GeneralParameterFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter, which GeneralParameter to fetch.
     */
    where?: GeneralParameterWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of GeneralParameters to fetch.
     */
    orderBy?: GeneralParameterOrderByWithRelationInput | GeneralParameterOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for GeneralParameters.
     */
    cursor?: GeneralParameterWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` GeneralParameters from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` GeneralParameters.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of GeneralParameters.
     */
    distinct?: GeneralParameterScalarFieldEnum | GeneralParameterScalarFieldEnum[]
  }

  /**
   * GeneralParameter findFirstOrThrow
   */
  export type GeneralParameterFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter, which GeneralParameter to fetch.
     */
    where?: GeneralParameterWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of GeneralParameters to fetch.
     */
    orderBy?: GeneralParameterOrderByWithRelationInput | GeneralParameterOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for GeneralParameters.
     */
    cursor?: GeneralParameterWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` GeneralParameters from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` GeneralParameters.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of GeneralParameters.
     */
    distinct?: GeneralParameterScalarFieldEnum | GeneralParameterScalarFieldEnum[]
  }

  /**
   * GeneralParameter findMany
   */
  export type GeneralParameterFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter, which GeneralParameters to fetch.
     */
    where?: GeneralParameterWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of GeneralParameters to fetch.
     */
    orderBy?: GeneralParameterOrderByWithRelationInput | GeneralParameterOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing GeneralParameters.
     */
    cursor?: GeneralParameterWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` GeneralParameters from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` GeneralParameters.
     */
    skip?: number
    distinct?: GeneralParameterScalarFieldEnum | GeneralParameterScalarFieldEnum[]
  }

  /**
   * GeneralParameter create
   */
  export type GeneralParameterCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * The data needed to create a GeneralParameter.
     */
    data: XOR<GeneralParameterCreateInput, GeneralParameterUncheckedCreateInput>
  }

  /**
   * GeneralParameter createMany
   */
  export type GeneralParameterCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many GeneralParameters.
     */
    data: GeneralParameterCreateManyInput | GeneralParameterCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * GeneralParameter createManyAndReturn
   */
  export type GeneralParameterCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * The data used to create many GeneralParameters.
     */
    data: GeneralParameterCreateManyInput | GeneralParameterCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * GeneralParameter update
   */
  export type GeneralParameterUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * The data needed to update a GeneralParameter.
     */
    data: XOR<GeneralParameterUpdateInput, GeneralParameterUncheckedUpdateInput>
    /**
     * Choose, which GeneralParameter to update.
     */
    where: GeneralParameterWhereUniqueInput
  }

  /**
   * GeneralParameter updateMany
   */
  export type GeneralParameterUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update GeneralParameters.
     */
    data: XOR<GeneralParameterUpdateManyMutationInput, GeneralParameterUncheckedUpdateManyInput>
    /**
     * Filter which GeneralParameters to update
     */
    where?: GeneralParameterWhereInput
    /**
     * Limit how many GeneralParameters to update.
     */
    limit?: number
  }

  /**
   * GeneralParameter updateManyAndReturn
   */
  export type GeneralParameterUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * The data used to update GeneralParameters.
     */
    data: XOR<GeneralParameterUpdateManyMutationInput, GeneralParameterUncheckedUpdateManyInput>
    /**
     * Filter which GeneralParameters to update
     */
    where?: GeneralParameterWhereInput
    /**
     * Limit how many GeneralParameters to update.
     */
    limit?: number
  }

  /**
   * GeneralParameter upsert
   */
  export type GeneralParameterUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * The filter to search for the GeneralParameter to update in case it exists.
     */
    where: GeneralParameterWhereUniqueInput
    /**
     * In case the GeneralParameter found by the `where` argument doesn't exist, create a new GeneralParameter with this data.
     */
    create: XOR<GeneralParameterCreateInput, GeneralParameterUncheckedCreateInput>
    /**
     * In case the GeneralParameter was found with the provided `where` argument, update it with this data.
     */
    update: XOR<GeneralParameterUpdateInput, GeneralParameterUncheckedUpdateInput>
  }

  /**
   * GeneralParameter delete
   */
  export type GeneralParameterDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
    /**
     * Filter which GeneralParameter to delete.
     */
    where: GeneralParameterWhereUniqueInput
  }

  /**
   * GeneralParameter deleteMany
   */
  export type GeneralParameterDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which GeneralParameters to delete
     */
    where?: GeneralParameterWhereInput
    /**
     * Limit how many GeneralParameters to delete.
     */
    limit?: number
  }

  /**
   * GeneralParameter without action
   */
  export type GeneralParameterDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the GeneralParameter
     */
    select?: GeneralParameterSelect<ExtArgs> | null
    /**
     * Omit specific fields from the GeneralParameter
     */
    omit?: GeneralParameterOmit<ExtArgs> | null
  }


  /**
   * Model VocabularyType
   */

  export type AggregateVocabularyType = {
    _count: VocabularyTypeCountAggregateOutputType | null
    _avg: VocabularyTypeAvgAggregateOutputType | null
    _sum: VocabularyTypeSumAggregateOutputType | null
    _min: VocabularyTypeMinAggregateOutputType | null
    _max: VocabularyTypeMaxAggregateOutputType | null
  }

  export type VocabularyTypeAvgAggregateOutputType = {
    version_lock: number | null
  }

  export type VocabularyTypeSumAggregateOutputType = {
    version_lock: number | null
  }

  export type VocabularyTypeMinAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    is_hierarchical: boolean | null
    is_system: boolean | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type VocabularyTypeMaxAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    is_hierarchical: boolean | null
    is_system: boolean | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type VocabularyTypeCountAggregateOutputType = {
    id: number
    tenant_id: number
    code: number
    libelle_fr: number
    libelle_ar: number
    is_hierarchical: number
    is_system: number
    created_at: number
    created_by: number
    updated_at: number
    updated_by: number
    version_lock: number
    _all: number
  }


  export type VocabularyTypeAvgAggregateInputType = {
    version_lock?: true
  }

  export type VocabularyTypeSumAggregateInputType = {
    version_lock?: true
  }

  export type VocabularyTypeMinAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    is_hierarchical?: true
    is_system?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type VocabularyTypeMaxAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    is_hierarchical?: true
    is_system?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type VocabularyTypeCountAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    is_hierarchical?: true
    is_system?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
    _all?: true
  }

  export type VocabularyTypeAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which VocabularyType to aggregate.
     */
    where?: VocabularyTypeWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyTypes to fetch.
     */
    orderBy?: VocabularyTypeOrderByWithRelationInput | VocabularyTypeOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: VocabularyTypeWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyTypes from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyTypes.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned VocabularyTypes
    **/
    _count?: true | VocabularyTypeCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to average
    **/
    _avg?: VocabularyTypeAvgAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to sum
    **/
    _sum?: VocabularyTypeSumAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: VocabularyTypeMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: VocabularyTypeMaxAggregateInputType
  }

  export type GetVocabularyTypeAggregateType<T extends VocabularyTypeAggregateArgs> = {
        [P in keyof T & keyof AggregateVocabularyType]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateVocabularyType[P]>
      : GetScalarType<T[P], AggregateVocabularyType[P]>
  }




  export type VocabularyTypeGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyTypeWhereInput
    orderBy?: VocabularyTypeOrderByWithAggregationInput | VocabularyTypeOrderByWithAggregationInput[]
    by: VocabularyTypeScalarFieldEnum[] | VocabularyTypeScalarFieldEnum
    having?: VocabularyTypeScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: VocabularyTypeCountAggregateInputType | true
    _avg?: VocabularyTypeAvgAggregateInputType
    _sum?: VocabularyTypeSumAggregateInputType
    _min?: VocabularyTypeMinAggregateInputType
    _max?: VocabularyTypeMaxAggregateInputType
  }

  export type VocabularyTypeGroupByOutputType = {
    id: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar: string | null
    is_hierarchical: boolean
    is_system: boolean
    created_at: Date
    created_by: string
    updated_at: Date
    updated_by: string
    version_lock: number
    _count: VocabularyTypeCountAggregateOutputType | null
    _avg: VocabularyTypeAvgAggregateOutputType | null
    _sum: VocabularyTypeSumAggregateOutputType | null
    _min: VocabularyTypeMinAggregateOutputType | null
    _max: VocabularyTypeMaxAggregateOutputType | null
  }

  type GetVocabularyTypeGroupByPayload<T extends VocabularyTypeGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<VocabularyTypeGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof VocabularyTypeGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], VocabularyTypeGroupByOutputType[P]>
            : GetScalarType<T[P], VocabularyTypeGroupByOutputType[P]>
        }
      >
    >


  export type VocabularyTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    vocabularies?: boolean | VocabularyType$vocabulariesArgs<ExtArgs>
    _count?: boolean | VocabularyTypeCountOutputTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabularyType"]>

  export type VocabularyTypeSelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }, ExtArgs["result"]["vocabularyType"]>

  export type VocabularyTypeSelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }, ExtArgs["result"]["vocabularyType"]>

  export type VocabularyTypeSelectScalar = {
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }

  export type VocabularyTypeOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "tenant_id" | "code" | "libelle_fr" | "libelle_ar" | "is_hierarchical" | "is_system" | "created_at" | "created_by" | "updated_at" | "updated_by" | "version_lock", ExtArgs["result"]["vocabularyType"]>
  export type VocabularyTypeInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    vocabularies?: boolean | VocabularyType$vocabulariesArgs<ExtArgs>
    _count?: boolean | VocabularyTypeCountOutputTypeDefaultArgs<ExtArgs>
  }
  export type VocabularyTypeIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}
  export type VocabularyTypeIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}

  export type $VocabularyTypePayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "VocabularyType"
    objects: {
      vocabularies: Prisma.$VocabularyPayload<ExtArgs>[]
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      tenant_id: string
      code: string
      libelle_fr: string
      libelle_ar: string | null
      is_hierarchical: boolean
      is_system: boolean
      created_at: Date
      created_by: string
      updated_at: Date
      updated_by: string
      version_lock: number
    }, ExtArgs["result"]["vocabularyType"]>
    composites: {}
  }

  type VocabularyTypeGetPayload<S extends boolean | null | undefined | VocabularyTypeDefaultArgs> = $Result.GetResult<Prisma.$VocabularyTypePayload, S>

  type VocabularyTypeCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<VocabularyTypeFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: VocabularyTypeCountAggregateInputType | true
    }

  export interface VocabularyTypeDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['VocabularyType'], meta: { name: 'VocabularyType' } }
    /**
     * Find zero or one VocabularyType that matches the filter.
     * @param {VocabularyTypeFindUniqueArgs} args - Arguments to find a VocabularyType
     * @example
     * // Get one VocabularyType
     * const vocabularyType = await prisma.vocabularyType.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends VocabularyTypeFindUniqueArgs>(args: SelectSubset<T, VocabularyTypeFindUniqueArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one VocabularyType that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {VocabularyTypeFindUniqueOrThrowArgs} args - Arguments to find a VocabularyType
     * @example
     * // Get one VocabularyType
     * const vocabularyType = await prisma.vocabularyType.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends VocabularyTypeFindUniqueOrThrowArgs>(args: SelectSubset<T, VocabularyTypeFindUniqueOrThrowArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first VocabularyType that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeFindFirstArgs} args - Arguments to find a VocabularyType
     * @example
     * // Get one VocabularyType
     * const vocabularyType = await prisma.vocabularyType.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends VocabularyTypeFindFirstArgs>(args?: SelectSubset<T, VocabularyTypeFindFirstArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first VocabularyType that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeFindFirstOrThrowArgs} args - Arguments to find a VocabularyType
     * @example
     * // Get one VocabularyType
     * const vocabularyType = await prisma.vocabularyType.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends VocabularyTypeFindFirstOrThrowArgs>(args?: SelectSubset<T, VocabularyTypeFindFirstOrThrowArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more VocabularyTypes that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all VocabularyTypes
     * const vocabularyTypes = await prisma.vocabularyType.findMany()
     * 
     * // Get first 10 VocabularyTypes
     * const vocabularyTypes = await prisma.vocabularyType.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const vocabularyTypeWithIdOnly = await prisma.vocabularyType.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends VocabularyTypeFindManyArgs>(args?: SelectSubset<T, VocabularyTypeFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a VocabularyType.
     * @param {VocabularyTypeCreateArgs} args - Arguments to create a VocabularyType.
     * @example
     * // Create one VocabularyType
     * const VocabularyType = await prisma.vocabularyType.create({
     *   data: {
     *     // ... data to create a VocabularyType
     *   }
     * })
     * 
     */
    create<T extends VocabularyTypeCreateArgs>(args: SelectSubset<T, VocabularyTypeCreateArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many VocabularyTypes.
     * @param {VocabularyTypeCreateManyArgs} args - Arguments to create many VocabularyTypes.
     * @example
     * // Create many VocabularyTypes
     * const vocabularyType = await prisma.vocabularyType.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends VocabularyTypeCreateManyArgs>(args?: SelectSubset<T, VocabularyTypeCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many VocabularyTypes and returns the data saved in the database.
     * @param {VocabularyTypeCreateManyAndReturnArgs} args - Arguments to create many VocabularyTypes.
     * @example
     * // Create many VocabularyTypes
     * const vocabularyType = await prisma.vocabularyType.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many VocabularyTypes and only return the `id`
     * const vocabularyTypeWithIdOnly = await prisma.vocabularyType.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends VocabularyTypeCreateManyAndReturnArgs>(args?: SelectSubset<T, VocabularyTypeCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a VocabularyType.
     * @param {VocabularyTypeDeleteArgs} args - Arguments to delete one VocabularyType.
     * @example
     * // Delete one VocabularyType
     * const VocabularyType = await prisma.vocabularyType.delete({
     *   where: {
     *     // ... filter to delete one VocabularyType
     *   }
     * })
     * 
     */
    delete<T extends VocabularyTypeDeleteArgs>(args: SelectSubset<T, VocabularyTypeDeleteArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one VocabularyType.
     * @param {VocabularyTypeUpdateArgs} args - Arguments to update one VocabularyType.
     * @example
     * // Update one VocabularyType
     * const vocabularyType = await prisma.vocabularyType.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends VocabularyTypeUpdateArgs>(args: SelectSubset<T, VocabularyTypeUpdateArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more VocabularyTypes.
     * @param {VocabularyTypeDeleteManyArgs} args - Arguments to filter VocabularyTypes to delete.
     * @example
     * // Delete a few VocabularyTypes
     * const { count } = await prisma.vocabularyType.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends VocabularyTypeDeleteManyArgs>(args?: SelectSubset<T, VocabularyTypeDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more VocabularyTypes.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many VocabularyTypes
     * const vocabularyType = await prisma.vocabularyType.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends VocabularyTypeUpdateManyArgs>(args: SelectSubset<T, VocabularyTypeUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more VocabularyTypes and returns the data updated in the database.
     * @param {VocabularyTypeUpdateManyAndReturnArgs} args - Arguments to update many VocabularyTypes.
     * @example
     * // Update many VocabularyTypes
     * const vocabularyType = await prisma.vocabularyType.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more VocabularyTypes and only return the `id`
     * const vocabularyTypeWithIdOnly = await prisma.vocabularyType.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends VocabularyTypeUpdateManyAndReturnArgs>(args: SelectSubset<T, VocabularyTypeUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one VocabularyType.
     * @param {VocabularyTypeUpsertArgs} args - Arguments to update or create a VocabularyType.
     * @example
     * // Update or create a VocabularyType
     * const vocabularyType = await prisma.vocabularyType.upsert({
     *   create: {
     *     // ... data to create a VocabularyType
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the VocabularyType we want to update
     *   }
     * })
     */
    upsert<T extends VocabularyTypeUpsertArgs>(args: SelectSubset<T, VocabularyTypeUpsertArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of VocabularyTypes.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeCountArgs} args - Arguments to filter VocabularyTypes to count.
     * @example
     * // Count the number of VocabularyTypes
     * const count = await prisma.vocabularyType.count({
     *   where: {
     *     // ... the filter for the VocabularyTypes we want to count
     *   }
     * })
    **/
    count<T extends VocabularyTypeCountArgs>(
      args?: Subset<T, VocabularyTypeCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], VocabularyTypeCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a VocabularyType.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends VocabularyTypeAggregateArgs>(args: Subset<T, VocabularyTypeAggregateArgs>): Prisma.PrismaPromise<GetVocabularyTypeAggregateType<T>>

    /**
     * Group by VocabularyType.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyTypeGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends VocabularyTypeGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: VocabularyTypeGroupByArgs['orderBy'] }
        : { orderBy?: VocabularyTypeGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, VocabularyTypeGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetVocabularyTypeGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the VocabularyType model
   */
  readonly fields: VocabularyTypeFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for VocabularyType.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__VocabularyTypeClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    vocabularies<T extends VocabularyType$vocabulariesArgs<ExtArgs> = {}>(args?: Subset<T, VocabularyType$vocabulariesArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the VocabularyType model
   */
  interface VocabularyTypeFieldRefs {
    readonly id: FieldRef<"VocabularyType", 'String'>
    readonly tenant_id: FieldRef<"VocabularyType", 'String'>
    readonly code: FieldRef<"VocabularyType", 'String'>
    readonly libelle_fr: FieldRef<"VocabularyType", 'String'>
    readonly libelle_ar: FieldRef<"VocabularyType", 'String'>
    readonly is_hierarchical: FieldRef<"VocabularyType", 'Boolean'>
    readonly is_system: FieldRef<"VocabularyType", 'Boolean'>
    readonly created_at: FieldRef<"VocabularyType", 'DateTime'>
    readonly created_by: FieldRef<"VocabularyType", 'String'>
    readonly updated_at: FieldRef<"VocabularyType", 'DateTime'>
    readonly updated_by: FieldRef<"VocabularyType", 'String'>
    readonly version_lock: FieldRef<"VocabularyType", 'Int'>
  }
    

  // Custom InputTypes
  /**
   * VocabularyType findUnique
   */
  export type VocabularyTypeFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyType to fetch.
     */
    where: VocabularyTypeWhereUniqueInput
  }

  /**
   * VocabularyType findUniqueOrThrow
   */
  export type VocabularyTypeFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyType to fetch.
     */
    where: VocabularyTypeWhereUniqueInput
  }

  /**
   * VocabularyType findFirst
   */
  export type VocabularyTypeFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyType to fetch.
     */
    where?: VocabularyTypeWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyTypes to fetch.
     */
    orderBy?: VocabularyTypeOrderByWithRelationInput | VocabularyTypeOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for VocabularyTypes.
     */
    cursor?: VocabularyTypeWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyTypes from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyTypes.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of VocabularyTypes.
     */
    distinct?: VocabularyTypeScalarFieldEnum | VocabularyTypeScalarFieldEnum[]
  }

  /**
   * VocabularyType findFirstOrThrow
   */
  export type VocabularyTypeFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyType to fetch.
     */
    where?: VocabularyTypeWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyTypes to fetch.
     */
    orderBy?: VocabularyTypeOrderByWithRelationInput | VocabularyTypeOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for VocabularyTypes.
     */
    cursor?: VocabularyTypeWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyTypes from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyTypes.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of VocabularyTypes.
     */
    distinct?: VocabularyTypeScalarFieldEnum | VocabularyTypeScalarFieldEnum[]
  }

  /**
   * VocabularyType findMany
   */
  export type VocabularyTypeFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyTypes to fetch.
     */
    where?: VocabularyTypeWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyTypes to fetch.
     */
    orderBy?: VocabularyTypeOrderByWithRelationInput | VocabularyTypeOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing VocabularyTypes.
     */
    cursor?: VocabularyTypeWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyTypes from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyTypes.
     */
    skip?: number
    distinct?: VocabularyTypeScalarFieldEnum | VocabularyTypeScalarFieldEnum[]
  }

  /**
   * VocabularyType create
   */
  export type VocabularyTypeCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * The data needed to create a VocabularyType.
     */
    data: XOR<VocabularyTypeCreateInput, VocabularyTypeUncheckedCreateInput>
  }

  /**
   * VocabularyType createMany
   */
  export type VocabularyTypeCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many VocabularyTypes.
     */
    data: VocabularyTypeCreateManyInput | VocabularyTypeCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * VocabularyType createManyAndReturn
   */
  export type VocabularyTypeCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * The data used to create many VocabularyTypes.
     */
    data: VocabularyTypeCreateManyInput | VocabularyTypeCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * VocabularyType update
   */
  export type VocabularyTypeUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * The data needed to update a VocabularyType.
     */
    data: XOR<VocabularyTypeUpdateInput, VocabularyTypeUncheckedUpdateInput>
    /**
     * Choose, which VocabularyType to update.
     */
    where: VocabularyTypeWhereUniqueInput
  }

  /**
   * VocabularyType updateMany
   */
  export type VocabularyTypeUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update VocabularyTypes.
     */
    data: XOR<VocabularyTypeUpdateManyMutationInput, VocabularyTypeUncheckedUpdateManyInput>
    /**
     * Filter which VocabularyTypes to update
     */
    where?: VocabularyTypeWhereInput
    /**
     * Limit how many VocabularyTypes to update.
     */
    limit?: number
  }

  /**
   * VocabularyType updateManyAndReturn
   */
  export type VocabularyTypeUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * The data used to update VocabularyTypes.
     */
    data: XOR<VocabularyTypeUpdateManyMutationInput, VocabularyTypeUncheckedUpdateManyInput>
    /**
     * Filter which VocabularyTypes to update
     */
    where?: VocabularyTypeWhereInput
    /**
     * Limit how many VocabularyTypes to update.
     */
    limit?: number
  }

  /**
   * VocabularyType upsert
   */
  export type VocabularyTypeUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * The filter to search for the VocabularyType to update in case it exists.
     */
    where: VocabularyTypeWhereUniqueInput
    /**
     * In case the VocabularyType found by the `where` argument doesn't exist, create a new VocabularyType with this data.
     */
    create: XOR<VocabularyTypeCreateInput, VocabularyTypeUncheckedCreateInput>
    /**
     * In case the VocabularyType was found with the provided `where` argument, update it with this data.
     */
    update: XOR<VocabularyTypeUpdateInput, VocabularyTypeUncheckedUpdateInput>
  }

  /**
   * VocabularyType delete
   */
  export type VocabularyTypeDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
    /**
     * Filter which VocabularyType to delete.
     */
    where: VocabularyTypeWhereUniqueInput
  }

  /**
   * VocabularyType deleteMany
   */
  export type VocabularyTypeDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which VocabularyTypes to delete
     */
    where?: VocabularyTypeWhereInput
    /**
     * Limit how many VocabularyTypes to delete.
     */
    limit?: number
  }

  /**
   * VocabularyType.vocabularies
   */
  export type VocabularyType$vocabulariesArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    where?: VocabularyWhereInput
    orderBy?: VocabularyOrderByWithRelationInput | VocabularyOrderByWithRelationInput[]
    cursor?: VocabularyWhereUniqueInput
    take?: number
    skip?: number
    distinct?: VocabularyScalarFieldEnum | VocabularyScalarFieldEnum[]
  }

  /**
   * VocabularyType without action
   */
  export type VocabularyTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyType
     */
    select?: VocabularyTypeSelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyType
     */
    omit?: VocabularyTypeOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyTypeInclude<ExtArgs> | null
  }


  /**
   * Model Vocabulary
   */

  export type AggregateVocabulary = {
    _count: VocabularyCountAggregateOutputType | null
    _avg: VocabularyAvgAggregateOutputType | null
    _sum: VocabularySumAggregateOutputType | null
    _min: VocabularyMinAggregateOutputType | null
    _max: VocabularyMaxAggregateOutputType | null
  }

  export type VocabularyAvgAggregateOutputType = {
    ordre_affichage: number | null
    version_lock: number | null
  }

  export type VocabularySumAggregateOutputType = {
    ordre_affichage: number | null
    version_lock: number | null
  }

  export type VocabularyMinAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    type_vocabulaire_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    ordre_affichage: number | null
    statut: $Enums.ActiveStatus | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type VocabularyMaxAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    type_vocabulaire_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    ordre_affichage: number | null
    statut: $Enums.ActiveStatus | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type VocabularyCountAggregateOutputType = {
    id: number
    tenant_id: number
    type_vocabulaire_id: number
    code: number
    libelle_fr: number
    libelle_ar: number
    ordre_affichage: number
    statut: number
    created_at: number
    created_by: number
    updated_at: number
    updated_by: number
    version_lock: number
    _all: number
  }


  export type VocabularyAvgAggregateInputType = {
    ordre_affichage?: true
    version_lock?: true
  }

  export type VocabularySumAggregateInputType = {
    ordre_affichage?: true
    version_lock?: true
  }

  export type VocabularyMinAggregateInputType = {
    id?: true
    tenant_id?: true
    type_vocabulaire_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    ordre_affichage?: true
    statut?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type VocabularyMaxAggregateInputType = {
    id?: true
    tenant_id?: true
    type_vocabulaire_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    ordre_affichage?: true
    statut?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type VocabularyCountAggregateInputType = {
    id?: true
    tenant_id?: true
    type_vocabulaire_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    ordre_affichage?: true
    statut?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
    _all?: true
  }

  export type VocabularyAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which Vocabulary to aggregate.
     */
    where?: VocabularyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Vocabularies to fetch.
     */
    orderBy?: VocabularyOrderByWithRelationInput | VocabularyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: VocabularyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Vocabularies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Vocabularies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned Vocabularies
    **/
    _count?: true | VocabularyCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to average
    **/
    _avg?: VocabularyAvgAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to sum
    **/
    _sum?: VocabularySumAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: VocabularyMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: VocabularyMaxAggregateInputType
  }

  export type GetVocabularyAggregateType<T extends VocabularyAggregateArgs> = {
        [P in keyof T & keyof AggregateVocabulary]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateVocabulary[P]>
      : GetScalarType<T[P], AggregateVocabulary[P]>
  }




  export type VocabularyGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyWhereInput
    orderBy?: VocabularyOrderByWithAggregationInput | VocabularyOrderByWithAggregationInput[]
    by: VocabularyScalarFieldEnum[] | VocabularyScalarFieldEnum
    having?: VocabularyScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: VocabularyCountAggregateInputType | true
    _avg?: VocabularyAvgAggregateInputType
    _sum?: VocabularySumAggregateInputType
    _min?: VocabularyMinAggregateInputType
    _max?: VocabularyMaxAggregateInputType
  }

  export type VocabularyGroupByOutputType = {
    id: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar: string | null
    ordre_affichage: number
    statut: $Enums.ActiveStatus
    created_at: Date
    created_by: string
    updated_at: Date
    updated_by: string
    version_lock: number
    _count: VocabularyCountAggregateOutputType | null
    _avg: VocabularyAvgAggregateOutputType | null
    _sum: VocabularySumAggregateOutputType | null
    _min: VocabularyMinAggregateOutputType | null
    _max: VocabularyMaxAggregateOutputType | null
  }

  type GetVocabularyGroupByPayload<T extends VocabularyGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<VocabularyGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof VocabularyGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], VocabularyGroupByOutputType[P]>
            : GetScalarType<T[P], VocabularyGroupByOutputType[P]>
        }
      >
    >


  export type VocabularySelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    type_vocabulaire_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    ordre_affichage?: boolean
    statut?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
    child_links?: boolean | Vocabulary$child_linksArgs<ExtArgs>
    parent_links?: boolean | Vocabulary$parent_linksArgs<ExtArgs>
    sectors?: boolean | Vocabulary$sectorsArgs<ExtArgs>
    _count?: boolean | VocabularyCountOutputTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabulary"]>

  export type VocabularySelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    type_vocabulaire_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    ordre_affichage?: boolean
    statut?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabulary"]>

  export type VocabularySelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    type_vocabulaire_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    ordre_affichage?: boolean
    statut?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabulary"]>

  export type VocabularySelectScalar = {
    id?: boolean
    tenant_id?: boolean
    type_vocabulaire_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    ordre_affichage?: boolean
    statut?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }

  export type VocabularyOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "tenant_id" | "type_vocabulaire_id" | "code" | "libelle_fr" | "libelle_ar" | "ordre_affichage" | "statut" | "created_at" | "created_by" | "updated_at" | "updated_by" | "version_lock", ExtArgs["result"]["vocabulary"]>
  export type VocabularyInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
    child_links?: boolean | Vocabulary$child_linksArgs<ExtArgs>
    parent_links?: boolean | Vocabulary$parent_linksArgs<ExtArgs>
    sectors?: boolean | Vocabulary$sectorsArgs<ExtArgs>
    _count?: boolean | VocabularyCountOutputTypeDefaultArgs<ExtArgs>
  }
  export type VocabularyIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
  }
  export type VocabularyIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    vocabulary_type?: boolean | VocabularyTypeDefaultArgs<ExtArgs>
  }

  export type $VocabularyPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "Vocabulary"
    objects: {
      vocabulary_type: Prisma.$VocabularyTypePayload<ExtArgs>
      child_links: Prisma.$VocabularyHierarchyPayload<ExtArgs>[]
      parent_links: Prisma.$VocabularyHierarchyPayload<ExtArgs>[]
      sectors: Prisma.$SectorZonePayload<ExtArgs>[]
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      tenant_id: string
      type_vocabulaire_id: string
      code: string
      libelle_fr: string
      libelle_ar: string | null
      ordre_affichage: number
      statut: $Enums.ActiveStatus
      created_at: Date
      created_by: string
      updated_at: Date
      updated_by: string
      version_lock: number
    }, ExtArgs["result"]["vocabulary"]>
    composites: {}
  }

  type VocabularyGetPayload<S extends boolean | null | undefined | VocabularyDefaultArgs> = $Result.GetResult<Prisma.$VocabularyPayload, S>

  type VocabularyCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<VocabularyFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: VocabularyCountAggregateInputType | true
    }

  export interface VocabularyDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['Vocabulary'], meta: { name: 'Vocabulary' } }
    /**
     * Find zero or one Vocabulary that matches the filter.
     * @param {VocabularyFindUniqueArgs} args - Arguments to find a Vocabulary
     * @example
     * // Get one Vocabulary
     * const vocabulary = await prisma.vocabulary.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends VocabularyFindUniqueArgs>(args: SelectSubset<T, VocabularyFindUniqueArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one Vocabulary that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {VocabularyFindUniqueOrThrowArgs} args - Arguments to find a Vocabulary
     * @example
     * // Get one Vocabulary
     * const vocabulary = await prisma.vocabulary.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends VocabularyFindUniqueOrThrowArgs>(args: SelectSubset<T, VocabularyFindUniqueOrThrowArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first Vocabulary that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyFindFirstArgs} args - Arguments to find a Vocabulary
     * @example
     * // Get one Vocabulary
     * const vocabulary = await prisma.vocabulary.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends VocabularyFindFirstArgs>(args?: SelectSubset<T, VocabularyFindFirstArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first Vocabulary that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyFindFirstOrThrowArgs} args - Arguments to find a Vocabulary
     * @example
     * // Get one Vocabulary
     * const vocabulary = await prisma.vocabulary.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends VocabularyFindFirstOrThrowArgs>(args?: SelectSubset<T, VocabularyFindFirstOrThrowArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more Vocabularies that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all Vocabularies
     * const vocabularies = await prisma.vocabulary.findMany()
     * 
     * // Get first 10 Vocabularies
     * const vocabularies = await prisma.vocabulary.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const vocabularyWithIdOnly = await prisma.vocabulary.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends VocabularyFindManyArgs>(args?: SelectSubset<T, VocabularyFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a Vocabulary.
     * @param {VocabularyCreateArgs} args - Arguments to create a Vocabulary.
     * @example
     * // Create one Vocabulary
     * const Vocabulary = await prisma.vocabulary.create({
     *   data: {
     *     // ... data to create a Vocabulary
     *   }
     * })
     * 
     */
    create<T extends VocabularyCreateArgs>(args: SelectSubset<T, VocabularyCreateArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many Vocabularies.
     * @param {VocabularyCreateManyArgs} args - Arguments to create many Vocabularies.
     * @example
     * // Create many Vocabularies
     * const vocabulary = await prisma.vocabulary.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends VocabularyCreateManyArgs>(args?: SelectSubset<T, VocabularyCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many Vocabularies and returns the data saved in the database.
     * @param {VocabularyCreateManyAndReturnArgs} args - Arguments to create many Vocabularies.
     * @example
     * // Create many Vocabularies
     * const vocabulary = await prisma.vocabulary.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many Vocabularies and only return the `id`
     * const vocabularyWithIdOnly = await prisma.vocabulary.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends VocabularyCreateManyAndReturnArgs>(args?: SelectSubset<T, VocabularyCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a Vocabulary.
     * @param {VocabularyDeleteArgs} args - Arguments to delete one Vocabulary.
     * @example
     * // Delete one Vocabulary
     * const Vocabulary = await prisma.vocabulary.delete({
     *   where: {
     *     // ... filter to delete one Vocabulary
     *   }
     * })
     * 
     */
    delete<T extends VocabularyDeleteArgs>(args: SelectSubset<T, VocabularyDeleteArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one Vocabulary.
     * @param {VocabularyUpdateArgs} args - Arguments to update one Vocabulary.
     * @example
     * // Update one Vocabulary
     * const vocabulary = await prisma.vocabulary.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends VocabularyUpdateArgs>(args: SelectSubset<T, VocabularyUpdateArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more Vocabularies.
     * @param {VocabularyDeleteManyArgs} args - Arguments to filter Vocabularies to delete.
     * @example
     * // Delete a few Vocabularies
     * const { count } = await prisma.vocabulary.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends VocabularyDeleteManyArgs>(args?: SelectSubset<T, VocabularyDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more Vocabularies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many Vocabularies
     * const vocabulary = await prisma.vocabulary.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends VocabularyUpdateManyArgs>(args: SelectSubset<T, VocabularyUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more Vocabularies and returns the data updated in the database.
     * @param {VocabularyUpdateManyAndReturnArgs} args - Arguments to update many Vocabularies.
     * @example
     * // Update many Vocabularies
     * const vocabulary = await prisma.vocabulary.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more Vocabularies and only return the `id`
     * const vocabularyWithIdOnly = await prisma.vocabulary.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends VocabularyUpdateManyAndReturnArgs>(args: SelectSubset<T, VocabularyUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one Vocabulary.
     * @param {VocabularyUpsertArgs} args - Arguments to update or create a Vocabulary.
     * @example
     * // Update or create a Vocabulary
     * const vocabulary = await prisma.vocabulary.upsert({
     *   create: {
     *     // ... data to create a Vocabulary
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the Vocabulary we want to update
     *   }
     * })
     */
    upsert<T extends VocabularyUpsertArgs>(args: SelectSubset<T, VocabularyUpsertArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of Vocabularies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyCountArgs} args - Arguments to filter Vocabularies to count.
     * @example
     * // Count the number of Vocabularies
     * const count = await prisma.vocabulary.count({
     *   where: {
     *     // ... the filter for the Vocabularies we want to count
     *   }
     * })
    **/
    count<T extends VocabularyCountArgs>(
      args?: Subset<T, VocabularyCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], VocabularyCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a Vocabulary.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends VocabularyAggregateArgs>(args: Subset<T, VocabularyAggregateArgs>): Prisma.PrismaPromise<GetVocabularyAggregateType<T>>

    /**
     * Group by Vocabulary.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends VocabularyGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: VocabularyGroupByArgs['orderBy'] }
        : { orderBy?: VocabularyGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, VocabularyGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetVocabularyGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the Vocabulary model
   */
  readonly fields: VocabularyFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for Vocabulary.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__VocabularyClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    vocabulary_type<T extends VocabularyTypeDefaultArgs<ExtArgs> = {}>(args?: Subset<T, VocabularyTypeDefaultArgs<ExtArgs>>): Prisma__VocabularyTypeClient<$Result.GetResult<Prisma.$VocabularyTypePayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    child_links<T extends Vocabulary$child_linksArgs<ExtArgs> = {}>(args?: Subset<T, Vocabulary$child_linksArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    parent_links<T extends Vocabulary$parent_linksArgs<ExtArgs> = {}>(args?: Subset<T, Vocabulary$parent_linksArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    sectors<T extends Vocabulary$sectorsArgs<ExtArgs> = {}>(args?: Subset<T, Vocabulary$sectorsArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the Vocabulary model
   */
  interface VocabularyFieldRefs {
    readonly id: FieldRef<"Vocabulary", 'String'>
    readonly tenant_id: FieldRef<"Vocabulary", 'String'>
    readonly type_vocabulaire_id: FieldRef<"Vocabulary", 'String'>
    readonly code: FieldRef<"Vocabulary", 'String'>
    readonly libelle_fr: FieldRef<"Vocabulary", 'String'>
    readonly libelle_ar: FieldRef<"Vocabulary", 'String'>
    readonly ordre_affichage: FieldRef<"Vocabulary", 'Int'>
    readonly statut: FieldRef<"Vocabulary", 'ActiveStatus'>
    readonly created_at: FieldRef<"Vocabulary", 'DateTime'>
    readonly created_by: FieldRef<"Vocabulary", 'String'>
    readonly updated_at: FieldRef<"Vocabulary", 'DateTime'>
    readonly updated_by: FieldRef<"Vocabulary", 'String'>
    readonly version_lock: FieldRef<"Vocabulary", 'Int'>
  }
    

  // Custom InputTypes
  /**
   * Vocabulary findUnique
   */
  export type VocabularyFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter, which Vocabulary to fetch.
     */
    where: VocabularyWhereUniqueInput
  }

  /**
   * Vocabulary findUniqueOrThrow
   */
  export type VocabularyFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter, which Vocabulary to fetch.
     */
    where: VocabularyWhereUniqueInput
  }

  /**
   * Vocabulary findFirst
   */
  export type VocabularyFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter, which Vocabulary to fetch.
     */
    where?: VocabularyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Vocabularies to fetch.
     */
    orderBy?: VocabularyOrderByWithRelationInput | VocabularyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for Vocabularies.
     */
    cursor?: VocabularyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Vocabularies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Vocabularies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of Vocabularies.
     */
    distinct?: VocabularyScalarFieldEnum | VocabularyScalarFieldEnum[]
  }

  /**
   * Vocabulary findFirstOrThrow
   */
  export type VocabularyFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter, which Vocabulary to fetch.
     */
    where?: VocabularyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Vocabularies to fetch.
     */
    orderBy?: VocabularyOrderByWithRelationInput | VocabularyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for Vocabularies.
     */
    cursor?: VocabularyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Vocabularies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Vocabularies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of Vocabularies.
     */
    distinct?: VocabularyScalarFieldEnum | VocabularyScalarFieldEnum[]
  }

  /**
   * Vocabulary findMany
   */
  export type VocabularyFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter, which Vocabularies to fetch.
     */
    where?: VocabularyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Vocabularies to fetch.
     */
    orderBy?: VocabularyOrderByWithRelationInput | VocabularyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing Vocabularies.
     */
    cursor?: VocabularyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Vocabularies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Vocabularies.
     */
    skip?: number
    distinct?: VocabularyScalarFieldEnum | VocabularyScalarFieldEnum[]
  }

  /**
   * Vocabulary create
   */
  export type VocabularyCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * The data needed to create a Vocabulary.
     */
    data: XOR<VocabularyCreateInput, VocabularyUncheckedCreateInput>
  }

  /**
   * Vocabulary createMany
   */
  export type VocabularyCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many Vocabularies.
     */
    data: VocabularyCreateManyInput | VocabularyCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * Vocabulary createManyAndReturn
   */
  export type VocabularyCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * The data used to create many Vocabularies.
     */
    data: VocabularyCreateManyInput | VocabularyCreateManyInput[]
    skipDuplicates?: boolean
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyIncludeCreateManyAndReturn<ExtArgs> | null
  }

  /**
   * Vocabulary update
   */
  export type VocabularyUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * The data needed to update a Vocabulary.
     */
    data: XOR<VocabularyUpdateInput, VocabularyUncheckedUpdateInput>
    /**
     * Choose, which Vocabulary to update.
     */
    where: VocabularyWhereUniqueInput
  }

  /**
   * Vocabulary updateMany
   */
  export type VocabularyUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update Vocabularies.
     */
    data: XOR<VocabularyUpdateManyMutationInput, VocabularyUncheckedUpdateManyInput>
    /**
     * Filter which Vocabularies to update
     */
    where?: VocabularyWhereInput
    /**
     * Limit how many Vocabularies to update.
     */
    limit?: number
  }

  /**
   * Vocabulary updateManyAndReturn
   */
  export type VocabularyUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * The data used to update Vocabularies.
     */
    data: XOR<VocabularyUpdateManyMutationInput, VocabularyUncheckedUpdateManyInput>
    /**
     * Filter which Vocabularies to update
     */
    where?: VocabularyWhereInput
    /**
     * Limit how many Vocabularies to update.
     */
    limit?: number
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyIncludeUpdateManyAndReturn<ExtArgs> | null
  }

  /**
   * Vocabulary upsert
   */
  export type VocabularyUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * The filter to search for the Vocabulary to update in case it exists.
     */
    where: VocabularyWhereUniqueInput
    /**
     * In case the Vocabulary found by the `where` argument doesn't exist, create a new Vocabulary with this data.
     */
    create: XOR<VocabularyCreateInput, VocabularyUncheckedCreateInput>
    /**
     * In case the Vocabulary was found with the provided `where` argument, update it with this data.
     */
    update: XOR<VocabularyUpdateInput, VocabularyUncheckedUpdateInput>
  }

  /**
   * Vocabulary delete
   */
  export type VocabularyDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
    /**
     * Filter which Vocabulary to delete.
     */
    where: VocabularyWhereUniqueInput
  }

  /**
   * Vocabulary deleteMany
   */
  export type VocabularyDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which Vocabularies to delete
     */
    where?: VocabularyWhereInput
    /**
     * Limit how many Vocabularies to delete.
     */
    limit?: number
  }

  /**
   * Vocabulary.child_links
   */
  export type Vocabulary$child_linksArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    where?: VocabularyHierarchyWhereInput
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    cursor?: VocabularyHierarchyWhereUniqueInput
    take?: number
    skip?: number
    distinct?: VocabularyHierarchyScalarFieldEnum | VocabularyHierarchyScalarFieldEnum[]
  }

  /**
   * Vocabulary.parent_links
   */
  export type Vocabulary$parent_linksArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    where?: VocabularyHierarchyWhereInput
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    cursor?: VocabularyHierarchyWhereUniqueInput
    take?: number
    skip?: number
    distinct?: VocabularyHierarchyScalarFieldEnum | VocabularyHierarchyScalarFieldEnum[]
  }

  /**
   * Vocabulary.sectors
   */
  export type Vocabulary$sectorsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    where?: SectorZoneWhereInput
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    cursor?: SectorZoneWhereUniqueInput
    take?: number
    skip?: number
    distinct?: SectorZoneScalarFieldEnum | SectorZoneScalarFieldEnum[]
  }

  /**
   * Vocabulary without action
   */
  export type VocabularyDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Vocabulary
     */
    select?: VocabularySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Vocabulary
     */
    omit?: VocabularyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyInclude<ExtArgs> | null
  }


  /**
   * Model VocabularyHierarchy
   */

  export type AggregateVocabularyHierarchy = {
    _count: VocabularyHierarchyCountAggregateOutputType | null
    _min: VocabularyHierarchyMinAggregateOutputType | null
    _max: VocabularyHierarchyMaxAggregateOutputType | null
  }

  export type VocabularyHierarchyMinAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    parent_vocabulaire_id: string | null
    child_vocabulaire_id: string | null
    created_at: Date | null
    created_by: string | null
  }

  export type VocabularyHierarchyMaxAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    parent_vocabulaire_id: string | null
    child_vocabulaire_id: string | null
    created_at: Date | null
    created_by: string | null
  }

  export type VocabularyHierarchyCountAggregateOutputType = {
    id: number
    tenant_id: number
    parent_vocabulaire_id: number
    child_vocabulaire_id: number
    created_at: number
    created_by: number
    _all: number
  }


  export type VocabularyHierarchyMinAggregateInputType = {
    id?: true
    tenant_id?: true
    parent_vocabulaire_id?: true
    child_vocabulaire_id?: true
    created_at?: true
    created_by?: true
  }

  export type VocabularyHierarchyMaxAggregateInputType = {
    id?: true
    tenant_id?: true
    parent_vocabulaire_id?: true
    child_vocabulaire_id?: true
    created_at?: true
    created_by?: true
  }

  export type VocabularyHierarchyCountAggregateInputType = {
    id?: true
    tenant_id?: true
    parent_vocabulaire_id?: true
    child_vocabulaire_id?: true
    created_at?: true
    created_by?: true
    _all?: true
  }

  export type VocabularyHierarchyAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which VocabularyHierarchy to aggregate.
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyHierarchies to fetch.
     */
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: VocabularyHierarchyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyHierarchies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyHierarchies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned VocabularyHierarchies
    **/
    _count?: true | VocabularyHierarchyCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: VocabularyHierarchyMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: VocabularyHierarchyMaxAggregateInputType
  }

  export type GetVocabularyHierarchyAggregateType<T extends VocabularyHierarchyAggregateArgs> = {
        [P in keyof T & keyof AggregateVocabularyHierarchy]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateVocabularyHierarchy[P]>
      : GetScalarType<T[P], AggregateVocabularyHierarchy[P]>
  }




  export type VocabularyHierarchyGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: VocabularyHierarchyWhereInput
    orderBy?: VocabularyHierarchyOrderByWithAggregationInput | VocabularyHierarchyOrderByWithAggregationInput[]
    by: VocabularyHierarchyScalarFieldEnum[] | VocabularyHierarchyScalarFieldEnum
    having?: VocabularyHierarchyScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: VocabularyHierarchyCountAggregateInputType | true
    _min?: VocabularyHierarchyMinAggregateInputType
    _max?: VocabularyHierarchyMaxAggregateInputType
  }

  export type VocabularyHierarchyGroupByOutputType = {
    id: string
    tenant_id: string
    parent_vocabulaire_id: string
    child_vocabulaire_id: string
    created_at: Date
    created_by: string
    _count: VocabularyHierarchyCountAggregateOutputType | null
    _min: VocabularyHierarchyMinAggregateOutputType | null
    _max: VocabularyHierarchyMaxAggregateOutputType | null
  }

  type GetVocabularyHierarchyGroupByPayload<T extends VocabularyHierarchyGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<VocabularyHierarchyGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof VocabularyHierarchyGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], VocabularyHierarchyGroupByOutputType[P]>
            : GetScalarType<T[P], VocabularyHierarchyGroupByOutputType[P]>
        }
      >
    >


  export type VocabularyHierarchySelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    parent_vocabulaire_id?: boolean
    child_vocabulaire_id?: boolean
    created_at?: boolean
    created_by?: boolean
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabularyHierarchy"]>

  export type VocabularyHierarchySelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    parent_vocabulaire_id?: boolean
    child_vocabulaire_id?: boolean
    created_at?: boolean
    created_by?: boolean
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabularyHierarchy"]>

  export type VocabularyHierarchySelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    parent_vocabulaire_id?: boolean
    child_vocabulaire_id?: boolean
    created_at?: boolean
    created_by?: boolean
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["vocabularyHierarchy"]>

  export type VocabularyHierarchySelectScalar = {
    id?: boolean
    tenant_id?: boolean
    parent_vocabulaire_id?: boolean
    child_vocabulaire_id?: boolean
    created_at?: boolean
    created_by?: boolean
  }

  export type VocabularyHierarchyOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "tenant_id" | "parent_vocabulaire_id" | "child_vocabulaire_id" | "created_at" | "created_by", ExtArgs["result"]["vocabularyHierarchy"]>
  export type VocabularyHierarchyInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }
  export type VocabularyHierarchyIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }
  export type VocabularyHierarchyIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    parent?: boolean | VocabularyDefaultArgs<ExtArgs>
    child?: boolean | VocabularyDefaultArgs<ExtArgs>
  }

  export type $VocabularyHierarchyPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "VocabularyHierarchy"
    objects: {
      parent: Prisma.$VocabularyPayload<ExtArgs>
      child: Prisma.$VocabularyPayload<ExtArgs>
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      tenant_id: string
      parent_vocabulaire_id: string
      child_vocabulaire_id: string
      created_at: Date
      created_by: string
    }, ExtArgs["result"]["vocabularyHierarchy"]>
    composites: {}
  }

  type VocabularyHierarchyGetPayload<S extends boolean | null | undefined | VocabularyHierarchyDefaultArgs> = $Result.GetResult<Prisma.$VocabularyHierarchyPayload, S>

  type VocabularyHierarchyCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<VocabularyHierarchyFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: VocabularyHierarchyCountAggregateInputType | true
    }

  export interface VocabularyHierarchyDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['VocabularyHierarchy'], meta: { name: 'VocabularyHierarchy' } }
    /**
     * Find zero or one VocabularyHierarchy that matches the filter.
     * @param {VocabularyHierarchyFindUniqueArgs} args - Arguments to find a VocabularyHierarchy
     * @example
     * // Get one VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends VocabularyHierarchyFindUniqueArgs>(args: SelectSubset<T, VocabularyHierarchyFindUniqueArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one VocabularyHierarchy that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {VocabularyHierarchyFindUniqueOrThrowArgs} args - Arguments to find a VocabularyHierarchy
     * @example
     * // Get one VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends VocabularyHierarchyFindUniqueOrThrowArgs>(args: SelectSubset<T, VocabularyHierarchyFindUniqueOrThrowArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first VocabularyHierarchy that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyFindFirstArgs} args - Arguments to find a VocabularyHierarchy
     * @example
     * // Get one VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends VocabularyHierarchyFindFirstArgs>(args?: SelectSubset<T, VocabularyHierarchyFindFirstArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first VocabularyHierarchy that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyFindFirstOrThrowArgs} args - Arguments to find a VocabularyHierarchy
     * @example
     * // Get one VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends VocabularyHierarchyFindFirstOrThrowArgs>(args?: SelectSubset<T, VocabularyHierarchyFindFirstOrThrowArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more VocabularyHierarchies that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all VocabularyHierarchies
     * const vocabularyHierarchies = await prisma.vocabularyHierarchy.findMany()
     * 
     * // Get first 10 VocabularyHierarchies
     * const vocabularyHierarchies = await prisma.vocabularyHierarchy.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const vocabularyHierarchyWithIdOnly = await prisma.vocabularyHierarchy.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends VocabularyHierarchyFindManyArgs>(args?: SelectSubset<T, VocabularyHierarchyFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a VocabularyHierarchy.
     * @param {VocabularyHierarchyCreateArgs} args - Arguments to create a VocabularyHierarchy.
     * @example
     * // Create one VocabularyHierarchy
     * const VocabularyHierarchy = await prisma.vocabularyHierarchy.create({
     *   data: {
     *     // ... data to create a VocabularyHierarchy
     *   }
     * })
     * 
     */
    create<T extends VocabularyHierarchyCreateArgs>(args: SelectSubset<T, VocabularyHierarchyCreateArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many VocabularyHierarchies.
     * @param {VocabularyHierarchyCreateManyArgs} args - Arguments to create many VocabularyHierarchies.
     * @example
     * // Create many VocabularyHierarchies
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends VocabularyHierarchyCreateManyArgs>(args?: SelectSubset<T, VocabularyHierarchyCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many VocabularyHierarchies and returns the data saved in the database.
     * @param {VocabularyHierarchyCreateManyAndReturnArgs} args - Arguments to create many VocabularyHierarchies.
     * @example
     * // Create many VocabularyHierarchies
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many VocabularyHierarchies and only return the `id`
     * const vocabularyHierarchyWithIdOnly = await prisma.vocabularyHierarchy.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends VocabularyHierarchyCreateManyAndReturnArgs>(args?: SelectSubset<T, VocabularyHierarchyCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a VocabularyHierarchy.
     * @param {VocabularyHierarchyDeleteArgs} args - Arguments to delete one VocabularyHierarchy.
     * @example
     * // Delete one VocabularyHierarchy
     * const VocabularyHierarchy = await prisma.vocabularyHierarchy.delete({
     *   where: {
     *     // ... filter to delete one VocabularyHierarchy
     *   }
     * })
     * 
     */
    delete<T extends VocabularyHierarchyDeleteArgs>(args: SelectSubset<T, VocabularyHierarchyDeleteArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one VocabularyHierarchy.
     * @param {VocabularyHierarchyUpdateArgs} args - Arguments to update one VocabularyHierarchy.
     * @example
     * // Update one VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends VocabularyHierarchyUpdateArgs>(args: SelectSubset<T, VocabularyHierarchyUpdateArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more VocabularyHierarchies.
     * @param {VocabularyHierarchyDeleteManyArgs} args - Arguments to filter VocabularyHierarchies to delete.
     * @example
     * // Delete a few VocabularyHierarchies
     * const { count } = await prisma.vocabularyHierarchy.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends VocabularyHierarchyDeleteManyArgs>(args?: SelectSubset<T, VocabularyHierarchyDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more VocabularyHierarchies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many VocabularyHierarchies
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends VocabularyHierarchyUpdateManyArgs>(args: SelectSubset<T, VocabularyHierarchyUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more VocabularyHierarchies and returns the data updated in the database.
     * @param {VocabularyHierarchyUpdateManyAndReturnArgs} args - Arguments to update many VocabularyHierarchies.
     * @example
     * // Update many VocabularyHierarchies
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more VocabularyHierarchies and only return the `id`
     * const vocabularyHierarchyWithIdOnly = await prisma.vocabularyHierarchy.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends VocabularyHierarchyUpdateManyAndReturnArgs>(args: SelectSubset<T, VocabularyHierarchyUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one VocabularyHierarchy.
     * @param {VocabularyHierarchyUpsertArgs} args - Arguments to update or create a VocabularyHierarchy.
     * @example
     * // Update or create a VocabularyHierarchy
     * const vocabularyHierarchy = await prisma.vocabularyHierarchy.upsert({
     *   create: {
     *     // ... data to create a VocabularyHierarchy
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the VocabularyHierarchy we want to update
     *   }
     * })
     */
    upsert<T extends VocabularyHierarchyUpsertArgs>(args: SelectSubset<T, VocabularyHierarchyUpsertArgs<ExtArgs>>): Prisma__VocabularyHierarchyClient<$Result.GetResult<Prisma.$VocabularyHierarchyPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of VocabularyHierarchies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyCountArgs} args - Arguments to filter VocabularyHierarchies to count.
     * @example
     * // Count the number of VocabularyHierarchies
     * const count = await prisma.vocabularyHierarchy.count({
     *   where: {
     *     // ... the filter for the VocabularyHierarchies we want to count
     *   }
     * })
    **/
    count<T extends VocabularyHierarchyCountArgs>(
      args?: Subset<T, VocabularyHierarchyCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], VocabularyHierarchyCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a VocabularyHierarchy.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends VocabularyHierarchyAggregateArgs>(args: Subset<T, VocabularyHierarchyAggregateArgs>): Prisma.PrismaPromise<GetVocabularyHierarchyAggregateType<T>>

    /**
     * Group by VocabularyHierarchy.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {VocabularyHierarchyGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends VocabularyHierarchyGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: VocabularyHierarchyGroupByArgs['orderBy'] }
        : { orderBy?: VocabularyHierarchyGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, VocabularyHierarchyGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetVocabularyHierarchyGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the VocabularyHierarchy model
   */
  readonly fields: VocabularyHierarchyFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for VocabularyHierarchy.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__VocabularyHierarchyClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    parent<T extends VocabularyDefaultArgs<ExtArgs> = {}>(args?: Subset<T, VocabularyDefaultArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    child<T extends VocabularyDefaultArgs<ExtArgs> = {}>(args?: Subset<T, VocabularyDefaultArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the VocabularyHierarchy model
   */
  interface VocabularyHierarchyFieldRefs {
    readonly id: FieldRef<"VocabularyHierarchy", 'String'>
    readonly tenant_id: FieldRef<"VocabularyHierarchy", 'String'>
    readonly parent_vocabulaire_id: FieldRef<"VocabularyHierarchy", 'String'>
    readonly child_vocabulaire_id: FieldRef<"VocabularyHierarchy", 'String'>
    readonly created_at: FieldRef<"VocabularyHierarchy", 'DateTime'>
    readonly created_by: FieldRef<"VocabularyHierarchy", 'String'>
  }
    

  // Custom InputTypes
  /**
   * VocabularyHierarchy findUnique
   */
  export type VocabularyHierarchyFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyHierarchy to fetch.
     */
    where: VocabularyHierarchyWhereUniqueInput
  }

  /**
   * VocabularyHierarchy findUniqueOrThrow
   */
  export type VocabularyHierarchyFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyHierarchy to fetch.
     */
    where: VocabularyHierarchyWhereUniqueInput
  }

  /**
   * VocabularyHierarchy findFirst
   */
  export type VocabularyHierarchyFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyHierarchy to fetch.
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyHierarchies to fetch.
     */
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for VocabularyHierarchies.
     */
    cursor?: VocabularyHierarchyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyHierarchies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyHierarchies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of VocabularyHierarchies.
     */
    distinct?: VocabularyHierarchyScalarFieldEnum | VocabularyHierarchyScalarFieldEnum[]
  }

  /**
   * VocabularyHierarchy findFirstOrThrow
   */
  export type VocabularyHierarchyFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyHierarchy to fetch.
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyHierarchies to fetch.
     */
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for VocabularyHierarchies.
     */
    cursor?: VocabularyHierarchyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyHierarchies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyHierarchies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of VocabularyHierarchies.
     */
    distinct?: VocabularyHierarchyScalarFieldEnum | VocabularyHierarchyScalarFieldEnum[]
  }

  /**
   * VocabularyHierarchy findMany
   */
  export type VocabularyHierarchyFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter, which VocabularyHierarchies to fetch.
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of VocabularyHierarchies to fetch.
     */
    orderBy?: VocabularyHierarchyOrderByWithRelationInput | VocabularyHierarchyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing VocabularyHierarchies.
     */
    cursor?: VocabularyHierarchyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` VocabularyHierarchies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` VocabularyHierarchies.
     */
    skip?: number
    distinct?: VocabularyHierarchyScalarFieldEnum | VocabularyHierarchyScalarFieldEnum[]
  }

  /**
   * VocabularyHierarchy create
   */
  export type VocabularyHierarchyCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * The data needed to create a VocabularyHierarchy.
     */
    data: XOR<VocabularyHierarchyCreateInput, VocabularyHierarchyUncheckedCreateInput>
  }

  /**
   * VocabularyHierarchy createMany
   */
  export type VocabularyHierarchyCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many VocabularyHierarchies.
     */
    data: VocabularyHierarchyCreateManyInput | VocabularyHierarchyCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * VocabularyHierarchy createManyAndReturn
   */
  export type VocabularyHierarchyCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * The data used to create many VocabularyHierarchies.
     */
    data: VocabularyHierarchyCreateManyInput | VocabularyHierarchyCreateManyInput[]
    skipDuplicates?: boolean
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyIncludeCreateManyAndReturn<ExtArgs> | null
  }

  /**
   * VocabularyHierarchy update
   */
  export type VocabularyHierarchyUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * The data needed to update a VocabularyHierarchy.
     */
    data: XOR<VocabularyHierarchyUpdateInput, VocabularyHierarchyUncheckedUpdateInput>
    /**
     * Choose, which VocabularyHierarchy to update.
     */
    where: VocabularyHierarchyWhereUniqueInput
  }

  /**
   * VocabularyHierarchy updateMany
   */
  export type VocabularyHierarchyUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update VocabularyHierarchies.
     */
    data: XOR<VocabularyHierarchyUpdateManyMutationInput, VocabularyHierarchyUncheckedUpdateManyInput>
    /**
     * Filter which VocabularyHierarchies to update
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * Limit how many VocabularyHierarchies to update.
     */
    limit?: number
  }

  /**
   * VocabularyHierarchy updateManyAndReturn
   */
  export type VocabularyHierarchyUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * The data used to update VocabularyHierarchies.
     */
    data: XOR<VocabularyHierarchyUpdateManyMutationInput, VocabularyHierarchyUncheckedUpdateManyInput>
    /**
     * Filter which VocabularyHierarchies to update
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * Limit how many VocabularyHierarchies to update.
     */
    limit?: number
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyIncludeUpdateManyAndReturn<ExtArgs> | null
  }

  /**
   * VocabularyHierarchy upsert
   */
  export type VocabularyHierarchyUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * The filter to search for the VocabularyHierarchy to update in case it exists.
     */
    where: VocabularyHierarchyWhereUniqueInput
    /**
     * In case the VocabularyHierarchy found by the `where` argument doesn't exist, create a new VocabularyHierarchy with this data.
     */
    create: XOR<VocabularyHierarchyCreateInput, VocabularyHierarchyUncheckedCreateInput>
    /**
     * In case the VocabularyHierarchy was found with the provided `where` argument, update it with this data.
     */
    update: XOR<VocabularyHierarchyUpdateInput, VocabularyHierarchyUncheckedUpdateInput>
  }

  /**
   * VocabularyHierarchy delete
   */
  export type VocabularyHierarchyDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
    /**
     * Filter which VocabularyHierarchy to delete.
     */
    where: VocabularyHierarchyWhereUniqueInput
  }

  /**
   * VocabularyHierarchy deleteMany
   */
  export type VocabularyHierarchyDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which VocabularyHierarchies to delete
     */
    where?: VocabularyHierarchyWhereInput
    /**
     * Limit how many VocabularyHierarchies to delete.
     */
    limit?: number
  }

  /**
   * VocabularyHierarchy without action
   */
  export type VocabularyHierarchyDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the VocabularyHierarchy
     */
    select?: VocabularyHierarchySelect<ExtArgs> | null
    /**
     * Omit specific fields from the VocabularyHierarchy
     */
    omit?: VocabularyHierarchyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: VocabularyHierarchyInclude<ExtArgs> | null
  }


  /**
   * Model SectorZone
   */

  export type AggregateSectorZone = {
    _count: SectorZoneCountAggregateOutputType | null
    _avg: SectorZoneAvgAggregateOutputType | null
    _sum: SectorZoneSumAggregateOutputType | null
    _min: SectorZoneMinAggregateOutputType | null
    _max: SectorZoneMaxAggregateOutputType | null
  }

  export type SectorZoneAvgAggregateOutputType = {
    version_lock: number | null
  }

  export type SectorZoneSumAggregateOutputType = {
    version_lock: number | null
  }

  export type SectorZoneMinAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    type_entite_id: string | null
    parent_id: string | null
    path: string | null
    responsable_user_id: string | null
    statut: $Enums.ActiveStatus | null
    description: string | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type SectorZoneMaxAggregateOutputType = {
    id: string | null
    tenant_id: string | null
    code: string | null
    libelle_fr: string | null
    libelle_ar: string | null
    type_entite_id: string | null
    parent_id: string | null
    path: string | null
    responsable_user_id: string | null
    statut: $Enums.ActiveStatus | null
    description: string | null
    created_at: Date | null
    created_by: string | null
    updated_at: Date | null
    updated_by: string | null
    version_lock: number | null
  }

  export type SectorZoneCountAggregateOutputType = {
    id: number
    tenant_id: number
    code: number
    libelle_fr: number
    libelle_ar: number
    type_entite_id: number
    parent_id: number
    path: number
    responsable_user_id: number
    statut: number
    description: number
    created_at: number
    created_by: number
    updated_at: number
    updated_by: number
    version_lock: number
    _all: number
  }


  export type SectorZoneAvgAggregateInputType = {
    version_lock?: true
  }

  export type SectorZoneSumAggregateInputType = {
    version_lock?: true
  }

  export type SectorZoneMinAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_entite_id?: true
    parent_id?: true
    path?: true
    responsable_user_id?: true
    statut?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type SectorZoneMaxAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_entite_id?: true
    parent_id?: true
    path?: true
    responsable_user_id?: true
    statut?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
  }

  export type SectorZoneCountAggregateInputType = {
    id?: true
    tenant_id?: true
    code?: true
    libelle_fr?: true
    libelle_ar?: true
    type_entite_id?: true
    parent_id?: true
    path?: true
    responsable_user_id?: true
    statut?: true
    description?: true
    created_at?: true
    created_by?: true
    updated_at?: true
    updated_by?: true
    version_lock?: true
    _all?: true
  }

  export type SectorZoneAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SectorZone to aggregate.
     */
    where?: SectorZoneWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SectorZones to fetch.
     */
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: SectorZoneWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SectorZones from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SectorZones.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned SectorZones
    **/
    _count?: true | SectorZoneCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to average
    **/
    _avg?: SectorZoneAvgAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to sum
    **/
    _sum?: SectorZoneSumAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: SectorZoneMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: SectorZoneMaxAggregateInputType
  }

  export type GetSectorZoneAggregateType<T extends SectorZoneAggregateArgs> = {
        [P in keyof T & keyof AggregateSectorZone]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateSectorZone[P]>
      : GetScalarType<T[P], AggregateSectorZone[P]>
  }




  export type SectorZoneGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SectorZoneWhereInput
    orderBy?: SectorZoneOrderByWithAggregationInput | SectorZoneOrderByWithAggregationInput[]
    by: SectorZoneScalarFieldEnum[] | SectorZoneScalarFieldEnum
    having?: SectorZoneScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: SectorZoneCountAggregateInputType | true
    _avg?: SectorZoneAvgAggregateInputType
    _sum?: SectorZoneSumAggregateInputType
    _min?: SectorZoneMinAggregateInputType
    _max?: SectorZoneMaxAggregateInputType
  }

  export type SectorZoneGroupByOutputType = {
    id: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar: string | null
    type_entite_id: string
    parent_id: string | null
    path: string
    responsable_user_id: string | null
    statut: $Enums.ActiveStatus
    description: string | null
    created_at: Date
    created_by: string
    updated_at: Date
    updated_by: string
    version_lock: number
    _count: SectorZoneCountAggregateOutputType | null
    _avg: SectorZoneAvgAggregateOutputType | null
    _sum: SectorZoneSumAggregateOutputType | null
    _min: SectorZoneMinAggregateOutputType | null
    _max: SectorZoneMaxAggregateOutputType | null
  }

  type GetSectorZoneGroupByPayload<T extends SectorZoneGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<SectorZoneGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof SectorZoneGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], SectorZoneGroupByOutputType[P]>
            : GetScalarType<T[P], SectorZoneGroupByOutputType[P]>
        }
      >
    >


  export type SectorZoneSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_entite_id?: boolean
    parent_id?: boolean
    path?: boolean
    responsable_user_id?: boolean
    statut?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
    children?: boolean | SectorZone$childrenArgs<ExtArgs>
    _count?: boolean | SectorZoneCountOutputTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["sectorZone"]>

  export type SectorZoneSelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_entite_id?: boolean
    parent_id?: boolean
    path?: boolean
    responsable_user_id?: boolean
    statut?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
  }, ExtArgs["result"]["sectorZone"]>

  export type SectorZoneSelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_entite_id?: boolean
    parent_id?: boolean
    path?: boolean
    responsable_user_id?: boolean
    statut?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
  }, ExtArgs["result"]["sectorZone"]>

  export type SectorZoneSelectScalar = {
    id?: boolean
    tenant_id?: boolean
    code?: boolean
    libelle_fr?: boolean
    libelle_ar?: boolean
    type_entite_id?: boolean
    parent_id?: boolean
    path?: boolean
    responsable_user_id?: boolean
    statut?: boolean
    description?: boolean
    created_at?: boolean
    created_by?: boolean
    updated_at?: boolean
    updated_by?: boolean
    version_lock?: boolean
  }

  export type SectorZoneOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "tenant_id" | "code" | "libelle_fr" | "libelle_ar" | "type_entite_id" | "parent_id" | "path" | "responsable_user_id" | "statut" | "description" | "created_at" | "created_by" | "updated_at" | "updated_by" | "version_lock", ExtArgs["result"]["sectorZone"]>
  export type SectorZoneInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
    children?: boolean | SectorZone$childrenArgs<ExtArgs>
    _count?: boolean | SectorZoneCountOutputTypeDefaultArgs<ExtArgs>
  }
  export type SectorZoneIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
  }
  export type SectorZoneIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    type_entite?: boolean | VocabularyDefaultArgs<ExtArgs>
    parent?: boolean | SectorZone$parentArgs<ExtArgs>
  }

  export type $SectorZonePayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "SectorZone"
    objects: {
      type_entite: Prisma.$VocabularyPayload<ExtArgs>
      parent: Prisma.$SectorZonePayload<ExtArgs> | null
      children: Prisma.$SectorZonePayload<ExtArgs>[]
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      tenant_id: string
      code: string
      libelle_fr: string
      libelle_ar: string | null
      type_entite_id: string
      parent_id: string | null
      path: string
      responsable_user_id: string | null
      statut: $Enums.ActiveStatus
      description: string | null
      created_at: Date
      created_by: string
      updated_at: Date
      updated_by: string
      version_lock: number
    }, ExtArgs["result"]["sectorZone"]>
    composites: {}
  }

  type SectorZoneGetPayload<S extends boolean | null | undefined | SectorZoneDefaultArgs> = $Result.GetResult<Prisma.$SectorZonePayload, S>

  type SectorZoneCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<SectorZoneFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: SectorZoneCountAggregateInputType | true
    }

  export interface SectorZoneDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['SectorZone'], meta: { name: 'SectorZone' } }
    /**
     * Find zero or one SectorZone that matches the filter.
     * @param {SectorZoneFindUniqueArgs} args - Arguments to find a SectorZone
     * @example
     * // Get one SectorZone
     * const sectorZone = await prisma.sectorZone.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends SectorZoneFindUniqueArgs>(args: SelectSubset<T, SectorZoneFindUniqueArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one SectorZone that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {SectorZoneFindUniqueOrThrowArgs} args - Arguments to find a SectorZone
     * @example
     * // Get one SectorZone
     * const sectorZone = await prisma.sectorZone.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends SectorZoneFindUniqueOrThrowArgs>(args: SelectSubset<T, SectorZoneFindUniqueOrThrowArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SectorZone that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneFindFirstArgs} args - Arguments to find a SectorZone
     * @example
     * // Get one SectorZone
     * const sectorZone = await prisma.sectorZone.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends SectorZoneFindFirstArgs>(args?: SelectSubset<T, SectorZoneFindFirstArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SectorZone that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneFindFirstOrThrowArgs} args - Arguments to find a SectorZone
     * @example
     * // Get one SectorZone
     * const sectorZone = await prisma.sectorZone.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends SectorZoneFindFirstOrThrowArgs>(args?: SelectSubset<T, SectorZoneFindFirstOrThrowArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more SectorZones that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all SectorZones
     * const sectorZones = await prisma.sectorZone.findMany()
     * 
     * // Get first 10 SectorZones
     * const sectorZones = await prisma.sectorZone.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const sectorZoneWithIdOnly = await prisma.sectorZone.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends SectorZoneFindManyArgs>(args?: SelectSubset<T, SectorZoneFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a SectorZone.
     * @param {SectorZoneCreateArgs} args - Arguments to create a SectorZone.
     * @example
     * // Create one SectorZone
     * const SectorZone = await prisma.sectorZone.create({
     *   data: {
     *     // ... data to create a SectorZone
     *   }
     * })
     * 
     */
    create<T extends SectorZoneCreateArgs>(args: SelectSubset<T, SectorZoneCreateArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many SectorZones.
     * @param {SectorZoneCreateManyArgs} args - Arguments to create many SectorZones.
     * @example
     * // Create many SectorZones
     * const sectorZone = await prisma.sectorZone.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends SectorZoneCreateManyArgs>(args?: SelectSubset<T, SectorZoneCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many SectorZones and returns the data saved in the database.
     * @param {SectorZoneCreateManyAndReturnArgs} args - Arguments to create many SectorZones.
     * @example
     * // Create many SectorZones
     * const sectorZone = await prisma.sectorZone.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many SectorZones and only return the `id`
     * const sectorZoneWithIdOnly = await prisma.sectorZone.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends SectorZoneCreateManyAndReturnArgs>(args?: SelectSubset<T, SectorZoneCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a SectorZone.
     * @param {SectorZoneDeleteArgs} args - Arguments to delete one SectorZone.
     * @example
     * // Delete one SectorZone
     * const SectorZone = await prisma.sectorZone.delete({
     *   where: {
     *     // ... filter to delete one SectorZone
     *   }
     * })
     * 
     */
    delete<T extends SectorZoneDeleteArgs>(args: SelectSubset<T, SectorZoneDeleteArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one SectorZone.
     * @param {SectorZoneUpdateArgs} args - Arguments to update one SectorZone.
     * @example
     * // Update one SectorZone
     * const sectorZone = await prisma.sectorZone.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends SectorZoneUpdateArgs>(args: SelectSubset<T, SectorZoneUpdateArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more SectorZones.
     * @param {SectorZoneDeleteManyArgs} args - Arguments to filter SectorZones to delete.
     * @example
     * // Delete a few SectorZones
     * const { count } = await prisma.sectorZone.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends SectorZoneDeleteManyArgs>(args?: SelectSubset<T, SectorZoneDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SectorZones.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many SectorZones
     * const sectorZone = await prisma.sectorZone.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends SectorZoneUpdateManyArgs>(args: SelectSubset<T, SectorZoneUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SectorZones and returns the data updated in the database.
     * @param {SectorZoneUpdateManyAndReturnArgs} args - Arguments to update many SectorZones.
     * @example
     * // Update many SectorZones
     * const sectorZone = await prisma.sectorZone.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more SectorZones and only return the `id`
     * const sectorZoneWithIdOnly = await prisma.sectorZone.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends SectorZoneUpdateManyAndReturnArgs>(args: SelectSubset<T, SectorZoneUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one SectorZone.
     * @param {SectorZoneUpsertArgs} args - Arguments to update or create a SectorZone.
     * @example
     * // Update or create a SectorZone
     * const sectorZone = await prisma.sectorZone.upsert({
     *   create: {
     *     // ... data to create a SectorZone
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the SectorZone we want to update
     *   }
     * })
     */
    upsert<T extends SectorZoneUpsertArgs>(args: SelectSubset<T, SectorZoneUpsertArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of SectorZones.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneCountArgs} args - Arguments to filter SectorZones to count.
     * @example
     * // Count the number of SectorZones
     * const count = await prisma.sectorZone.count({
     *   where: {
     *     // ... the filter for the SectorZones we want to count
     *   }
     * })
    **/
    count<T extends SectorZoneCountArgs>(
      args?: Subset<T, SectorZoneCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], SectorZoneCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a SectorZone.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends SectorZoneAggregateArgs>(args: Subset<T, SectorZoneAggregateArgs>): Prisma.PrismaPromise<GetSectorZoneAggregateType<T>>

    /**
     * Group by SectorZone.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SectorZoneGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends SectorZoneGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: SectorZoneGroupByArgs['orderBy'] }
        : { orderBy?: SectorZoneGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, SectorZoneGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetSectorZoneGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the SectorZone model
   */
  readonly fields: SectorZoneFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for SectorZone.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__SectorZoneClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    type_entite<T extends VocabularyDefaultArgs<ExtArgs> = {}>(args?: Subset<T, VocabularyDefaultArgs<ExtArgs>>): Prisma__VocabularyClient<$Result.GetResult<Prisma.$VocabularyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    parent<T extends SectorZone$parentArgs<ExtArgs> = {}>(args?: Subset<T, SectorZone$parentArgs<ExtArgs>>): Prisma__SectorZoneClient<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>
    children<T extends SectorZone$childrenArgs<ExtArgs> = {}>(args?: Subset<T, SectorZone$childrenArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SectorZonePayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the SectorZone model
   */
  interface SectorZoneFieldRefs {
    readonly id: FieldRef<"SectorZone", 'String'>
    readonly tenant_id: FieldRef<"SectorZone", 'String'>
    readonly code: FieldRef<"SectorZone", 'String'>
    readonly libelle_fr: FieldRef<"SectorZone", 'String'>
    readonly libelle_ar: FieldRef<"SectorZone", 'String'>
    readonly type_entite_id: FieldRef<"SectorZone", 'String'>
    readonly parent_id: FieldRef<"SectorZone", 'String'>
    readonly path: FieldRef<"SectorZone", 'String'>
    readonly responsable_user_id: FieldRef<"SectorZone", 'String'>
    readonly statut: FieldRef<"SectorZone", 'ActiveStatus'>
    readonly description: FieldRef<"SectorZone", 'String'>
    readonly created_at: FieldRef<"SectorZone", 'DateTime'>
    readonly created_by: FieldRef<"SectorZone", 'String'>
    readonly updated_at: FieldRef<"SectorZone", 'DateTime'>
    readonly updated_by: FieldRef<"SectorZone", 'String'>
    readonly version_lock: FieldRef<"SectorZone", 'Int'>
  }
    

  // Custom InputTypes
  /**
   * SectorZone findUnique
   */
  export type SectorZoneFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter, which SectorZone to fetch.
     */
    where: SectorZoneWhereUniqueInput
  }

  /**
   * SectorZone findUniqueOrThrow
   */
  export type SectorZoneFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter, which SectorZone to fetch.
     */
    where: SectorZoneWhereUniqueInput
  }

  /**
   * SectorZone findFirst
   */
  export type SectorZoneFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter, which SectorZone to fetch.
     */
    where?: SectorZoneWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SectorZones to fetch.
     */
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SectorZones.
     */
    cursor?: SectorZoneWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SectorZones from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SectorZones.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SectorZones.
     */
    distinct?: SectorZoneScalarFieldEnum | SectorZoneScalarFieldEnum[]
  }

  /**
   * SectorZone findFirstOrThrow
   */
  export type SectorZoneFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter, which SectorZone to fetch.
     */
    where?: SectorZoneWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SectorZones to fetch.
     */
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SectorZones.
     */
    cursor?: SectorZoneWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SectorZones from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SectorZones.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SectorZones.
     */
    distinct?: SectorZoneScalarFieldEnum | SectorZoneScalarFieldEnum[]
  }

  /**
   * SectorZone findMany
   */
  export type SectorZoneFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter, which SectorZones to fetch.
     */
    where?: SectorZoneWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SectorZones to fetch.
     */
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing SectorZones.
     */
    cursor?: SectorZoneWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SectorZones from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SectorZones.
     */
    skip?: number
    distinct?: SectorZoneScalarFieldEnum | SectorZoneScalarFieldEnum[]
  }

  /**
   * SectorZone create
   */
  export type SectorZoneCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * The data needed to create a SectorZone.
     */
    data: XOR<SectorZoneCreateInput, SectorZoneUncheckedCreateInput>
  }

  /**
   * SectorZone createMany
   */
  export type SectorZoneCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many SectorZones.
     */
    data: SectorZoneCreateManyInput | SectorZoneCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * SectorZone createManyAndReturn
   */
  export type SectorZoneCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * The data used to create many SectorZones.
     */
    data: SectorZoneCreateManyInput | SectorZoneCreateManyInput[]
    skipDuplicates?: boolean
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneIncludeCreateManyAndReturn<ExtArgs> | null
  }

  /**
   * SectorZone update
   */
  export type SectorZoneUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * The data needed to update a SectorZone.
     */
    data: XOR<SectorZoneUpdateInput, SectorZoneUncheckedUpdateInput>
    /**
     * Choose, which SectorZone to update.
     */
    where: SectorZoneWhereUniqueInput
  }

  /**
   * SectorZone updateMany
   */
  export type SectorZoneUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update SectorZones.
     */
    data: XOR<SectorZoneUpdateManyMutationInput, SectorZoneUncheckedUpdateManyInput>
    /**
     * Filter which SectorZones to update
     */
    where?: SectorZoneWhereInput
    /**
     * Limit how many SectorZones to update.
     */
    limit?: number
  }

  /**
   * SectorZone updateManyAndReturn
   */
  export type SectorZoneUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * The data used to update SectorZones.
     */
    data: XOR<SectorZoneUpdateManyMutationInput, SectorZoneUncheckedUpdateManyInput>
    /**
     * Filter which SectorZones to update
     */
    where?: SectorZoneWhereInput
    /**
     * Limit how many SectorZones to update.
     */
    limit?: number
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneIncludeUpdateManyAndReturn<ExtArgs> | null
  }

  /**
   * SectorZone upsert
   */
  export type SectorZoneUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * The filter to search for the SectorZone to update in case it exists.
     */
    where: SectorZoneWhereUniqueInput
    /**
     * In case the SectorZone found by the `where` argument doesn't exist, create a new SectorZone with this data.
     */
    create: XOR<SectorZoneCreateInput, SectorZoneUncheckedCreateInput>
    /**
     * In case the SectorZone was found with the provided `where` argument, update it with this data.
     */
    update: XOR<SectorZoneUpdateInput, SectorZoneUncheckedUpdateInput>
  }

  /**
   * SectorZone delete
   */
  export type SectorZoneDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    /**
     * Filter which SectorZone to delete.
     */
    where: SectorZoneWhereUniqueInput
  }

  /**
   * SectorZone deleteMany
   */
  export type SectorZoneDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SectorZones to delete
     */
    where?: SectorZoneWhereInput
    /**
     * Limit how many SectorZones to delete.
     */
    limit?: number
  }

  /**
   * SectorZone.parent
   */
  export type SectorZone$parentArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    where?: SectorZoneWhereInput
  }

  /**
   * SectorZone.children
   */
  export type SectorZone$childrenArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
    where?: SectorZoneWhereInput
    orderBy?: SectorZoneOrderByWithRelationInput | SectorZoneOrderByWithRelationInput[]
    cursor?: SectorZoneWhereUniqueInput
    take?: number
    skip?: number
    distinct?: SectorZoneScalarFieldEnum | SectorZoneScalarFieldEnum[]
  }

  /**
   * SectorZone without action
   */
  export type SectorZoneDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SectorZone
     */
    select?: SectorZoneSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SectorZone
     */
    omit?: SectorZoneOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SectorZoneInclude<ExtArgs> | null
  }


  /**
   * Enums
   */

  export const TransactionIsolationLevel: {
    ReadUncommitted: 'ReadUncommitted',
    ReadCommitted: 'ReadCommitted',
    RepeatableRead: 'RepeatableRead',
    Serializable: 'Serializable'
  };

  export type TransactionIsolationLevel = (typeof TransactionIsolationLevel)[keyof typeof TransactionIsolationLevel]


  export const GeneralParameterScalarFieldEnum: {
    id: 'id',
    tenant_id: 'tenant_id',
    code: 'code',
    libelle_fr: 'libelle_fr',
    libelle_ar: 'libelle_ar',
    type_valeur: 'type_valeur',
    valeur_numerique: 'valeur_numerique',
    valeur_string: 'valeur_string',
    modifiable: 'modifiable',
    description: 'description',
    created_at: 'created_at',
    created_by: 'created_by',
    updated_at: 'updated_at',
    updated_by: 'updated_by',
    version_lock: 'version_lock'
  };

  export type GeneralParameterScalarFieldEnum = (typeof GeneralParameterScalarFieldEnum)[keyof typeof GeneralParameterScalarFieldEnum]


  export const VocabularyTypeScalarFieldEnum: {
    id: 'id',
    tenant_id: 'tenant_id',
    code: 'code',
    libelle_fr: 'libelle_fr',
    libelle_ar: 'libelle_ar',
    is_hierarchical: 'is_hierarchical',
    is_system: 'is_system',
    created_at: 'created_at',
    created_by: 'created_by',
    updated_at: 'updated_at',
    updated_by: 'updated_by',
    version_lock: 'version_lock'
  };

  export type VocabularyTypeScalarFieldEnum = (typeof VocabularyTypeScalarFieldEnum)[keyof typeof VocabularyTypeScalarFieldEnum]


  export const VocabularyScalarFieldEnum: {
    id: 'id',
    tenant_id: 'tenant_id',
    type_vocabulaire_id: 'type_vocabulaire_id',
    code: 'code',
    libelle_fr: 'libelle_fr',
    libelle_ar: 'libelle_ar',
    ordre_affichage: 'ordre_affichage',
    statut: 'statut',
    created_at: 'created_at',
    created_by: 'created_by',
    updated_at: 'updated_at',
    updated_by: 'updated_by',
    version_lock: 'version_lock'
  };

  export type VocabularyScalarFieldEnum = (typeof VocabularyScalarFieldEnum)[keyof typeof VocabularyScalarFieldEnum]


  export const VocabularyHierarchyScalarFieldEnum: {
    id: 'id',
    tenant_id: 'tenant_id',
    parent_vocabulaire_id: 'parent_vocabulaire_id',
    child_vocabulaire_id: 'child_vocabulaire_id',
    created_at: 'created_at',
    created_by: 'created_by'
  };

  export type VocabularyHierarchyScalarFieldEnum = (typeof VocabularyHierarchyScalarFieldEnum)[keyof typeof VocabularyHierarchyScalarFieldEnum]


  export const SectorZoneScalarFieldEnum: {
    id: 'id',
    tenant_id: 'tenant_id',
    code: 'code',
    libelle_fr: 'libelle_fr',
    libelle_ar: 'libelle_ar',
    type_entite_id: 'type_entite_id',
    parent_id: 'parent_id',
    path: 'path',
    responsable_user_id: 'responsable_user_id',
    statut: 'statut',
    description: 'description',
    created_at: 'created_at',
    created_by: 'created_by',
    updated_at: 'updated_at',
    updated_by: 'updated_by',
    version_lock: 'version_lock'
  };

  export type SectorZoneScalarFieldEnum = (typeof SectorZoneScalarFieldEnum)[keyof typeof SectorZoneScalarFieldEnum]


  export const SortOrder: {
    asc: 'asc',
    desc: 'desc'
  };

  export type SortOrder = (typeof SortOrder)[keyof typeof SortOrder]


  export const QueryMode: {
    default: 'default',
    insensitive: 'insensitive'
  };

  export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode]


  export const NullsOrder: {
    first: 'first',
    last: 'last'
  };

  export type NullsOrder = (typeof NullsOrder)[keyof typeof NullsOrder]


  /**
   * Field references
   */


  /**
   * Reference to a field of type 'String'
   */
  export type StringFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'String'>
    


  /**
   * Reference to a field of type 'String[]'
   */
  export type ListStringFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'String[]'>
    


  /**
   * Reference to a field of type 'GeneralParameterValueType'
   */
  export type EnumGeneralParameterValueTypeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'GeneralParameterValueType'>
    


  /**
   * Reference to a field of type 'GeneralParameterValueType[]'
   */
  export type ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'GeneralParameterValueType[]'>
    


  /**
   * Reference to a field of type 'Decimal'
   */
  export type DecimalFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Decimal'>
    


  /**
   * Reference to a field of type 'Decimal[]'
   */
  export type ListDecimalFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Decimal[]'>
    


  /**
   * Reference to a field of type 'Boolean'
   */
  export type BooleanFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Boolean'>
    


  /**
   * Reference to a field of type 'DateTime'
   */
  export type DateTimeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'DateTime'>
    


  /**
   * Reference to a field of type 'DateTime[]'
   */
  export type ListDateTimeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'DateTime[]'>
    


  /**
   * Reference to a field of type 'Int'
   */
  export type IntFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Int'>
    


  /**
   * Reference to a field of type 'Int[]'
   */
  export type ListIntFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Int[]'>
    


  /**
   * Reference to a field of type 'ActiveStatus'
   */
  export type EnumActiveStatusFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'ActiveStatus'>
    


  /**
   * Reference to a field of type 'ActiveStatus[]'
   */
  export type ListEnumActiveStatusFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'ActiveStatus[]'>
    


  /**
   * Reference to a field of type 'Float'
   */
  export type FloatFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Float'>
    


  /**
   * Reference to a field of type 'Float[]'
   */
  export type ListFloatFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Float[]'>
    
  /**
   * Deep Input Types
   */


  export type GeneralParameterWhereInput = {
    AND?: GeneralParameterWhereInput | GeneralParameterWhereInput[]
    OR?: GeneralParameterWhereInput[]
    NOT?: GeneralParameterWhereInput | GeneralParameterWhereInput[]
    id?: UuidFilter<"GeneralParameter"> | string
    tenant_id?: UuidFilter<"GeneralParameter"> | string
    code?: StringFilter<"GeneralParameter"> | string
    libelle_fr?: StringFilter<"GeneralParameter"> | string
    libelle_ar?: StringNullableFilter<"GeneralParameter"> | string | null
    type_valeur?: EnumGeneralParameterValueTypeFilter<"GeneralParameter"> | $Enums.GeneralParameterValueType
    valeur_numerique?: DecimalNullableFilter<"GeneralParameter"> | Decimal | DecimalJsLike | number | string | null
    valeur_string?: StringNullableFilter<"GeneralParameter"> | string | null
    modifiable?: BoolFilter<"GeneralParameter"> | boolean
    description?: StringNullableFilter<"GeneralParameter"> | string | null
    created_at?: DateTimeFilter<"GeneralParameter"> | Date | string
    created_by?: UuidFilter<"GeneralParameter"> | string
    updated_at?: DateTimeFilter<"GeneralParameter"> | Date | string
    updated_by?: UuidFilter<"GeneralParameter"> | string
    version_lock?: IntFilter<"GeneralParameter"> | number
  }

  export type GeneralParameterOrderByWithRelationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    type_valeur?: SortOrder
    valeur_numerique?: SortOrderInput | SortOrder
    valeur_string?: SortOrderInput | SortOrder
    modifiable?: SortOrder
    description?: SortOrderInput | SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type GeneralParameterWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    tenant_id_code?: GeneralParameterTenant_idCodeCompoundUniqueInput
    AND?: GeneralParameterWhereInput | GeneralParameterWhereInput[]
    OR?: GeneralParameterWhereInput[]
    NOT?: GeneralParameterWhereInput | GeneralParameterWhereInput[]
    tenant_id?: UuidFilter<"GeneralParameter"> | string
    code?: StringFilter<"GeneralParameter"> | string
    libelle_fr?: StringFilter<"GeneralParameter"> | string
    libelle_ar?: StringNullableFilter<"GeneralParameter"> | string | null
    type_valeur?: EnumGeneralParameterValueTypeFilter<"GeneralParameter"> | $Enums.GeneralParameterValueType
    valeur_numerique?: DecimalNullableFilter<"GeneralParameter"> | Decimal | DecimalJsLike | number | string | null
    valeur_string?: StringNullableFilter<"GeneralParameter"> | string | null
    modifiable?: BoolFilter<"GeneralParameter"> | boolean
    description?: StringNullableFilter<"GeneralParameter"> | string | null
    created_at?: DateTimeFilter<"GeneralParameter"> | Date | string
    created_by?: UuidFilter<"GeneralParameter"> | string
    updated_at?: DateTimeFilter<"GeneralParameter"> | Date | string
    updated_by?: UuidFilter<"GeneralParameter"> | string
    version_lock?: IntFilter<"GeneralParameter"> | number
  }, "id" | "tenant_id_code">

  export type GeneralParameterOrderByWithAggregationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    type_valeur?: SortOrder
    valeur_numerique?: SortOrderInput | SortOrder
    valeur_string?: SortOrderInput | SortOrder
    modifiable?: SortOrder
    description?: SortOrderInput | SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    _count?: GeneralParameterCountOrderByAggregateInput
    _avg?: GeneralParameterAvgOrderByAggregateInput
    _max?: GeneralParameterMaxOrderByAggregateInput
    _min?: GeneralParameterMinOrderByAggregateInput
    _sum?: GeneralParameterSumOrderByAggregateInput
  }

  export type GeneralParameterScalarWhereWithAggregatesInput = {
    AND?: GeneralParameterScalarWhereWithAggregatesInput | GeneralParameterScalarWhereWithAggregatesInput[]
    OR?: GeneralParameterScalarWhereWithAggregatesInput[]
    NOT?: GeneralParameterScalarWhereWithAggregatesInput | GeneralParameterScalarWhereWithAggregatesInput[]
    id?: UuidWithAggregatesFilter<"GeneralParameter"> | string
    tenant_id?: UuidWithAggregatesFilter<"GeneralParameter"> | string
    code?: StringWithAggregatesFilter<"GeneralParameter"> | string
    libelle_fr?: StringWithAggregatesFilter<"GeneralParameter"> | string
    libelle_ar?: StringNullableWithAggregatesFilter<"GeneralParameter"> | string | null
    type_valeur?: EnumGeneralParameterValueTypeWithAggregatesFilter<"GeneralParameter"> | $Enums.GeneralParameterValueType
    valeur_numerique?: DecimalNullableWithAggregatesFilter<"GeneralParameter"> | Decimal | DecimalJsLike | number | string | null
    valeur_string?: StringNullableWithAggregatesFilter<"GeneralParameter"> | string | null
    modifiable?: BoolWithAggregatesFilter<"GeneralParameter"> | boolean
    description?: StringNullableWithAggregatesFilter<"GeneralParameter"> | string | null
    created_at?: DateTimeWithAggregatesFilter<"GeneralParameter"> | Date | string
    created_by?: UuidWithAggregatesFilter<"GeneralParameter"> | string
    updated_at?: DateTimeWithAggregatesFilter<"GeneralParameter"> | Date | string
    updated_by?: UuidWithAggregatesFilter<"GeneralParameter"> | string
    version_lock?: IntWithAggregatesFilter<"GeneralParameter"> | number
  }

  export type VocabularyTypeWhereInput = {
    AND?: VocabularyTypeWhereInput | VocabularyTypeWhereInput[]
    OR?: VocabularyTypeWhereInput[]
    NOT?: VocabularyTypeWhereInput | VocabularyTypeWhereInput[]
    id?: UuidFilter<"VocabularyType"> | string
    tenant_id?: UuidFilter<"VocabularyType"> | string
    code?: StringFilter<"VocabularyType"> | string
    libelle_fr?: StringFilter<"VocabularyType"> | string
    libelle_ar?: StringNullableFilter<"VocabularyType"> | string | null
    is_hierarchical?: BoolFilter<"VocabularyType"> | boolean
    is_system?: BoolFilter<"VocabularyType"> | boolean
    created_at?: DateTimeFilter<"VocabularyType"> | Date | string
    created_by?: UuidFilter<"VocabularyType"> | string
    updated_at?: DateTimeFilter<"VocabularyType"> | Date | string
    updated_by?: UuidFilter<"VocabularyType"> | string
    version_lock?: IntFilter<"VocabularyType"> | number
    vocabularies?: VocabularyListRelationFilter
  }

  export type VocabularyTypeOrderByWithRelationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    is_hierarchical?: SortOrder
    is_system?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    vocabularies?: VocabularyOrderByRelationAggregateInput
  }

  export type VocabularyTypeWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    tenant_id_code?: VocabularyTypeTenant_idCodeCompoundUniqueInput
    AND?: VocabularyTypeWhereInput | VocabularyTypeWhereInput[]
    OR?: VocabularyTypeWhereInput[]
    NOT?: VocabularyTypeWhereInput | VocabularyTypeWhereInput[]
    tenant_id?: UuidFilter<"VocabularyType"> | string
    code?: StringFilter<"VocabularyType"> | string
    libelle_fr?: StringFilter<"VocabularyType"> | string
    libelle_ar?: StringNullableFilter<"VocabularyType"> | string | null
    is_hierarchical?: BoolFilter<"VocabularyType"> | boolean
    is_system?: BoolFilter<"VocabularyType"> | boolean
    created_at?: DateTimeFilter<"VocabularyType"> | Date | string
    created_by?: UuidFilter<"VocabularyType"> | string
    updated_at?: DateTimeFilter<"VocabularyType"> | Date | string
    updated_by?: UuidFilter<"VocabularyType"> | string
    version_lock?: IntFilter<"VocabularyType"> | number
    vocabularies?: VocabularyListRelationFilter
  }, "id" | "tenant_id_code">

  export type VocabularyTypeOrderByWithAggregationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    is_hierarchical?: SortOrder
    is_system?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    _count?: VocabularyTypeCountOrderByAggregateInput
    _avg?: VocabularyTypeAvgOrderByAggregateInput
    _max?: VocabularyTypeMaxOrderByAggregateInput
    _min?: VocabularyTypeMinOrderByAggregateInput
    _sum?: VocabularyTypeSumOrderByAggregateInput
  }

  export type VocabularyTypeScalarWhereWithAggregatesInput = {
    AND?: VocabularyTypeScalarWhereWithAggregatesInput | VocabularyTypeScalarWhereWithAggregatesInput[]
    OR?: VocabularyTypeScalarWhereWithAggregatesInput[]
    NOT?: VocabularyTypeScalarWhereWithAggregatesInput | VocabularyTypeScalarWhereWithAggregatesInput[]
    id?: UuidWithAggregatesFilter<"VocabularyType"> | string
    tenant_id?: UuidWithAggregatesFilter<"VocabularyType"> | string
    code?: StringWithAggregatesFilter<"VocabularyType"> | string
    libelle_fr?: StringWithAggregatesFilter<"VocabularyType"> | string
    libelle_ar?: StringNullableWithAggregatesFilter<"VocabularyType"> | string | null
    is_hierarchical?: BoolWithAggregatesFilter<"VocabularyType"> | boolean
    is_system?: BoolWithAggregatesFilter<"VocabularyType"> | boolean
    created_at?: DateTimeWithAggregatesFilter<"VocabularyType"> | Date | string
    created_by?: UuidWithAggregatesFilter<"VocabularyType"> | string
    updated_at?: DateTimeWithAggregatesFilter<"VocabularyType"> | Date | string
    updated_by?: UuidWithAggregatesFilter<"VocabularyType"> | string
    version_lock?: IntWithAggregatesFilter<"VocabularyType"> | number
  }

  export type VocabularyWhereInput = {
    AND?: VocabularyWhereInput | VocabularyWhereInput[]
    OR?: VocabularyWhereInput[]
    NOT?: VocabularyWhereInput | VocabularyWhereInput[]
    id?: UuidFilter<"Vocabulary"> | string
    tenant_id?: UuidFilter<"Vocabulary"> | string
    type_vocabulaire_id?: UuidFilter<"Vocabulary"> | string
    code?: StringFilter<"Vocabulary"> | string
    libelle_fr?: StringFilter<"Vocabulary"> | string
    libelle_ar?: StringNullableFilter<"Vocabulary"> | string | null
    ordre_affichage?: IntFilter<"Vocabulary"> | number
    statut?: EnumActiveStatusFilter<"Vocabulary"> | $Enums.ActiveStatus
    created_at?: DateTimeFilter<"Vocabulary"> | Date | string
    created_by?: UuidFilter<"Vocabulary"> | string
    updated_at?: DateTimeFilter<"Vocabulary"> | Date | string
    updated_by?: UuidFilter<"Vocabulary"> | string
    version_lock?: IntFilter<"Vocabulary"> | number
    vocabulary_type?: XOR<VocabularyTypeScalarRelationFilter, VocabularyTypeWhereInput>
    child_links?: VocabularyHierarchyListRelationFilter
    parent_links?: VocabularyHierarchyListRelationFilter
    sectors?: SectorZoneListRelationFilter
  }

  export type VocabularyOrderByWithRelationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    type_vocabulaire_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    ordre_affichage?: SortOrder
    statut?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    vocabulary_type?: VocabularyTypeOrderByWithRelationInput
    child_links?: VocabularyHierarchyOrderByRelationAggregateInput
    parent_links?: VocabularyHierarchyOrderByRelationAggregateInput
    sectors?: SectorZoneOrderByRelationAggregateInput
  }

  export type VocabularyWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    tenant_id_type_vocabulaire_id_code?: VocabularyTenant_idType_vocabulaire_idCodeCompoundUniqueInput
    AND?: VocabularyWhereInput | VocabularyWhereInput[]
    OR?: VocabularyWhereInput[]
    NOT?: VocabularyWhereInput | VocabularyWhereInput[]
    tenant_id?: UuidFilter<"Vocabulary"> | string
    type_vocabulaire_id?: UuidFilter<"Vocabulary"> | string
    code?: StringFilter<"Vocabulary"> | string
    libelle_fr?: StringFilter<"Vocabulary"> | string
    libelle_ar?: StringNullableFilter<"Vocabulary"> | string | null
    ordre_affichage?: IntFilter<"Vocabulary"> | number
    statut?: EnumActiveStatusFilter<"Vocabulary"> | $Enums.ActiveStatus
    created_at?: DateTimeFilter<"Vocabulary"> | Date | string
    created_by?: UuidFilter<"Vocabulary"> | string
    updated_at?: DateTimeFilter<"Vocabulary"> | Date | string
    updated_by?: UuidFilter<"Vocabulary"> | string
    version_lock?: IntFilter<"Vocabulary"> | number
    vocabulary_type?: XOR<VocabularyTypeScalarRelationFilter, VocabularyTypeWhereInput>
    child_links?: VocabularyHierarchyListRelationFilter
    parent_links?: VocabularyHierarchyListRelationFilter
    sectors?: SectorZoneListRelationFilter
  }, "id" | "tenant_id_type_vocabulaire_id_code">

  export type VocabularyOrderByWithAggregationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    type_vocabulaire_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    ordre_affichage?: SortOrder
    statut?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    _count?: VocabularyCountOrderByAggregateInput
    _avg?: VocabularyAvgOrderByAggregateInput
    _max?: VocabularyMaxOrderByAggregateInput
    _min?: VocabularyMinOrderByAggregateInput
    _sum?: VocabularySumOrderByAggregateInput
  }

  export type VocabularyScalarWhereWithAggregatesInput = {
    AND?: VocabularyScalarWhereWithAggregatesInput | VocabularyScalarWhereWithAggregatesInput[]
    OR?: VocabularyScalarWhereWithAggregatesInput[]
    NOT?: VocabularyScalarWhereWithAggregatesInput | VocabularyScalarWhereWithAggregatesInput[]
    id?: UuidWithAggregatesFilter<"Vocabulary"> | string
    tenant_id?: UuidWithAggregatesFilter<"Vocabulary"> | string
    type_vocabulaire_id?: UuidWithAggregatesFilter<"Vocabulary"> | string
    code?: StringWithAggregatesFilter<"Vocabulary"> | string
    libelle_fr?: StringWithAggregatesFilter<"Vocabulary"> | string
    libelle_ar?: StringNullableWithAggregatesFilter<"Vocabulary"> | string | null
    ordre_affichage?: IntWithAggregatesFilter<"Vocabulary"> | number
    statut?: EnumActiveStatusWithAggregatesFilter<"Vocabulary"> | $Enums.ActiveStatus
    created_at?: DateTimeWithAggregatesFilter<"Vocabulary"> | Date | string
    created_by?: UuidWithAggregatesFilter<"Vocabulary"> | string
    updated_at?: DateTimeWithAggregatesFilter<"Vocabulary"> | Date | string
    updated_by?: UuidWithAggregatesFilter<"Vocabulary"> | string
    version_lock?: IntWithAggregatesFilter<"Vocabulary"> | number
  }

  export type VocabularyHierarchyWhereInput = {
    AND?: VocabularyHierarchyWhereInput | VocabularyHierarchyWhereInput[]
    OR?: VocabularyHierarchyWhereInput[]
    NOT?: VocabularyHierarchyWhereInput | VocabularyHierarchyWhereInput[]
    id?: UuidFilter<"VocabularyHierarchy"> | string
    tenant_id?: UuidFilter<"VocabularyHierarchy"> | string
    parent_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    child_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    created_at?: DateTimeFilter<"VocabularyHierarchy"> | Date | string
    created_by?: UuidFilter<"VocabularyHierarchy"> | string
    parent?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
    child?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
  }

  export type VocabularyHierarchyOrderByWithRelationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    parent_vocabulaire_id?: SortOrder
    child_vocabulaire_id?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    parent?: VocabularyOrderByWithRelationInput
    child?: VocabularyOrderByWithRelationInput
  }

  export type VocabularyHierarchyWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    tenant_id_parent_vocabulaire_id_child_vocabulaire_id?: VocabularyHierarchyTenant_idParent_vocabulaire_idChild_vocabulaire_idCompoundUniqueInput
    AND?: VocabularyHierarchyWhereInput | VocabularyHierarchyWhereInput[]
    OR?: VocabularyHierarchyWhereInput[]
    NOT?: VocabularyHierarchyWhereInput | VocabularyHierarchyWhereInput[]
    tenant_id?: UuidFilter<"VocabularyHierarchy"> | string
    parent_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    child_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    created_at?: DateTimeFilter<"VocabularyHierarchy"> | Date | string
    created_by?: UuidFilter<"VocabularyHierarchy"> | string
    parent?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
    child?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
  }, "id" | "tenant_id_parent_vocabulaire_id_child_vocabulaire_id">

  export type VocabularyHierarchyOrderByWithAggregationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    parent_vocabulaire_id?: SortOrder
    child_vocabulaire_id?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    _count?: VocabularyHierarchyCountOrderByAggregateInput
    _max?: VocabularyHierarchyMaxOrderByAggregateInput
    _min?: VocabularyHierarchyMinOrderByAggregateInput
  }

  export type VocabularyHierarchyScalarWhereWithAggregatesInput = {
    AND?: VocabularyHierarchyScalarWhereWithAggregatesInput | VocabularyHierarchyScalarWhereWithAggregatesInput[]
    OR?: VocabularyHierarchyScalarWhereWithAggregatesInput[]
    NOT?: VocabularyHierarchyScalarWhereWithAggregatesInput | VocabularyHierarchyScalarWhereWithAggregatesInput[]
    id?: UuidWithAggregatesFilter<"VocabularyHierarchy"> | string
    tenant_id?: UuidWithAggregatesFilter<"VocabularyHierarchy"> | string
    parent_vocabulaire_id?: UuidWithAggregatesFilter<"VocabularyHierarchy"> | string
    child_vocabulaire_id?: UuidWithAggregatesFilter<"VocabularyHierarchy"> | string
    created_at?: DateTimeWithAggregatesFilter<"VocabularyHierarchy"> | Date | string
    created_by?: UuidWithAggregatesFilter<"VocabularyHierarchy"> | string
  }

  export type SectorZoneWhereInput = {
    AND?: SectorZoneWhereInput | SectorZoneWhereInput[]
    OR?: SectorZoneWhereInput[]
    NOT?: SectorZoneWhereInput | SectorZoneWhereInput[]
    id?: UuidFilter<"SectorZone"> | string
    tenant_id?: UuidFilter<"SectorZone"> | string
    code?: StringFilter<"SectorZone"> | string
    libelle_fr?: StringFilter<"SectorZone"> | string
    libelle_ar?: StringNullableFilter<"SectorZone"> | string | null
    type_entite_id?: UuidFilter<"SectorZone"> | string
    parent_id?: UuidNullableFilter<"SectorZone"> | string | null
    path?: StringFilter<"SectorZone"> | string
    responsable_user_id?: UuidNullableFilter<"SectorZone"> | string | null
    statut?: EnumActiveStatusFilter<"SectorZone"> | $Enums.ActiveStatus
    description?: StringNullableFilter<"SectorZone"> | string | null
    created_at?: DateTimeFilter<"SectorZone"> | Date | string
    created_by?: UuidFilter<"SectorZone"> | string
    updated_at?: DateTimeFilter<"SectorZone"> | Date | string
    updated_by?: UuidFilter<"SectorZone"> | string
    version_lock?: IntFilter<"SectorZone"> | number
    type_entite?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
    parent?: XOR<SectorZoneNullableScalarRelationFilter, SectorZoneWhereInput> | null
    children?: SectorZoneListRelationFilter
  }

  export type SectorZoneOrderByWithRelationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    type_entite_id?: SortOrder
    parent_id?: SortOrderInput | SortOrder
    path?: SortOrder
    responsable_user_id?: SortOrderInput | SortOrder
    statut?: SortOrder
    description?: SortOrderInput | SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    type_entite?: VocabularyOrderByWithRelationInput
    parent?: SectorZoneOrderByWithRelationInput
    children?: SectorZoneOrderByRelationAggregateInput
  }

  export type SectorZoneWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    tenant_id_code?: SectorZoneTenant_idCodeCompoundUniqueInput
    AND?: SectorZoneWhereInput | SectorZoneWhereInput[]
    OR?: SectorZoneWhereInput[]
    NOT?: SectorZoneWhereInput | SectorZoneWhereInput[]
    tenant_id?: UuidFilter<"SectorZone"> | string
    code?: StringFilter<"SectorZone"> | string
    libelle_fr?: StringFilter<"SectorZone"> | string
    libelle_ar?: StringNullableFilter<"SectorZone"> | string | null
    type_entite_id?: UuidFilter<"SectorZone"> | string
    parent_id?: UuidNullableFilter<"SectorZone"> | string | null
    path?: StringFilter<"SectorZone"> | string
    responsable_user_id?: UuidNullableFilter<"SectorZone"> | string | null
    statut?: EnumActiveStatusFilter<"SectorZone"> | $Enums.ActiveStatus
    description?: StringNullableFilter<"SectorZone"> | string | null
    created_at?: DateTimeFilter<"SectorZone"> | Date | string
    created_by?: UuidFilter<"SectorZone"> | string
    updated_at?: DateTimeFilter<"SectorZone"> | Date | string
    updated_by?: UuidFilter<"SectorZone"> | string
    version_lock?: IntFilter<"SectorZone"> | number
    type_entite?: XOR<VocabularyScalarRelationFilter, VocabularyWhereInput>
    parent?: XOR<SectorZoneNullableScalarRelationFilter, SectorZoneWhereInput> | null
    children?: SectorZoneListRelationFilter
  }, "id" | "tenant_id_code">

  export type SectorZoneOrderByWithAggregationInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrderInput | SortOrder
    type_entite_id?: SortOrder
    parent_id?: SortOrderInput | SortOrder
    path?: SortOrder
    responsable_user_id?: SortOrderInput | SortOrder
    statut?: SortOrder
    description?: SortOrderInput | SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
    _count?: SectorZoneCountOrderByAggregateInput
    _avg?: SectorZoneAvgOrderByAggregateInput
    _max?: SectorZoneMaxOrderByAggregateInput
    _min?: SectorZoneMinOrderByAggregateInput
    _sum?: SectorZoneSumOrderByAggregateInput
  }

  export type SectorZoneScalarWhereWithAggregatesInput = {
    AND?: SectorZoneScalarWhereWithAggregatesInput | SectorZoneScalarWhereWithAggregatesInput[]
    OR?: SectorZoneScalarWhereWithAggregatesInput[]
    NOT?: SectorZoneScalarWhereWithAggregatesInput | SectorZoneScalarWhereWithAggregatesInput[]
    id?: UuidWithAggregatesFilter<"SectorZone"> | string
    tenant_id?: UuidWithAggregatesFilter<"SectorZone"> | string
    code?: StringWithAggregatesFilter<"SectorZone"> | string
    libelle_fr?: StringWithAggregatesFilter<"SectorZone"> | string
    libelle_ar?: StringNullableWithAggregatesFilter<"SectorZone"> | string | null
    type_entite_id?: UuidWithAggregatesFilter<"SectorZone"> | string
    parent_id?: UuidNullableWithAggregatesFilter<"SectorZone"> | string | null
    path?: StringWithAggregatesFilter<"SectorZone"> | string
    responsable_user_id?: UuidNullableWithAggregatesFilter<"SectorZone"> | string | null
    statut?: EnumActiveStatusWithAggregatesFilter<"SectorZone"> | $Enums.ActiveStatus
    description?: StringNullableWithAggregatesFilter<"SectorZone"> | string | null
    created_at?: DateTimeWithAggregatesFilter<"SectorZone"> | Date | string
    created_by?: UuidWithAggregatesFilter<"SectorZone"> | string
    updated_at?: DateTimeWithAggregatesFilter<"SectorZone"> | Date | string
    updated_by?: UuidWithAggregatesFilter<"SectorZone"> | string
    version_lock?: IntWithAggregatesFilter<"SectorZone"> | number
  }

  export type GeneralParameterCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_valeur: $Enums.GeneralParameterValueType
    valeur_numerique?: Decimal | DecimalJsLike | number | string | null
    valeur_string?: string | null
    modifiable?: boolean
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type GeneralParameterUncheckedCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_valeur: $Enums.GeneralParameterValueType
    valeur_numerique?: Decimal | DecimalJsLike | number | string | null
    valeur_string?: string | null
    modifiable?: boolean
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type GeneralParameterUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_valeur?: EnumGeneralParameterValueTypeFieldUpdateOperationsInput | $Enums.GeneralParameterValueType
    valeur_numerique?: NullableDecimalFieldUpdateOperationsInput | Decimal | DecimalJsLike | number | string | null
    valeur_string?: NullableStringFieldUpdateOperationsInput | string | null
    modifiable?: BoolFieldUpdateOperationsInput | boolean
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type GeneralParameterUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_valeur?: EnumGeneralParameterValueTypeFieldUpdateOperationsInput | $Enums.GeneralParameterValueType
    valeur_numerique?: NullableDecimalFieldUpdateOperationsInput | Decimal | DecimalJsLike | number | string | null
    valeur_string?: NullableStringFieldUpdateOperationsInput | string | null
    modifiable?: BoolFieldUpdateOperationsInput | boolean
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type GeneralParameterCreateManyInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_valeur: $Enums.GeneralParameterValueType
    valeur_numerique?: Decimal | DecimalJsLike | number | string | null
    valeur_string?: string | null
    modifiable?: boolean
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type GeneralParameterUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_valeur?: EnumGeneralParameterValueTypeFieldUpdateOperationsInput | $Enums.GeneralParameterValueType
    valeur_numerique?: NullableDecimalFieldUpdateOperationsInput | Decimal | DecimalJsLike | number | string | null
    valeur_string?: NullableStringFieldUpdateOperationsInput | string | null
    modifiable?: BoolFieldUpdateOperationsInput | boolean
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type GeneralParameterUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_valeur?: EnumGeneralParameterValueTypeFieldUpdateOperationsInput | $Enums.GeneralParameterValueType
    valeur_numerique?: NullableDecimalFieldUpdateOperationsInput | Decimal | DecimalJsLike | number | string | null
    valeur_string?: NullableStringFieldUpdateOperationsInput | string | null
    modifiable?: BoolFieldUpdateOperationsInput | boolean
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyTypeCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabularies?: VocabularyCreateNestedManyWithoutVocabulary_typeInput
  }

  export type VocabularyTypeUncheckedCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabularies?: VocabularyUncheckedCreateNestedManyWithoutVocabulary_typeInput
  }

  export type VocabularyTypeUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabularies?: VocabularyUpdateManyWithoutVocabulary_typeNestedInput
  }

  export type VocabularyTypeUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabularies?: VocabularyUncheckedUpdateManyWithoutVocabulary_typeNestedInput
  }

  export type VocabularyTypeCreateManyInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyTypeUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyTypeUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabulary_type: VocabularyTypeCreateNestedOneWithoutVocabulariesInput
    child_links?: VocabularyHierarchyCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyCreateNestedManyWithoutChildInput
    sectors?: SectorZoneCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyUncheckedCreateInput = {
    id?: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    child_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutChildInput
    sectors?: SectorZoneUncheckedCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabulary_type?: VocabularyTypeUpdateOneRequiredWithoutVocabulariesNestedInput
    child_links?: VocabularyHierarchyUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    type_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    child_links?: VocabularyHierarchyUncheckedUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUncheckedUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUncheckedUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyCreateManyInput = {
    id?: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    type_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyHierarchyCreateInput = {
    id?: string
    tenant_id: string
    created_at?: Date | string
    created_by: string
    parent: VocabularyCreateNestedOneWithoutChild_linksInput
    child: VocabularyCreateNestedOneWithoutParent_linksInput
  }

  export type VocabularyHierarchyUncheckedCreateInput = {
    id?: string
    tenant_id: string
    parent_vocabulaire_id: string
    child_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type VocabularyHierarchyUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    parent?: VocabularyUpdateOneRequiredWithoutChild_linksNestedInput
    child?: VocabularyUpdateOneRequiredWithoutParent_linksNestedInput
  }

  export type VocabularyHierarchyUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    parent_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    child_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type VocabularyHierarchyCreateManyInput = {
    id?: string
    tenant_id: string
    parent_vocabulaire_id: string
    child_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type VocabularyHierarchyUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type VocabularyHierarchyUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    parent_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    child_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type SectorZoneCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    type_entite: VocabularyCreateNestedOneWithoutSectorsInput
    parent?: SectorZoneCreateNestedOneWithoutChildrenInput
    children?: SectorZoneCreateNestedManyWithoutParentInput
  }

  export type SectorZoneUncheckedCreateInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_entite_id: string
    parent_id?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    children?: SectorZoneUncheckedCreateNestedManyWithoutParentInput
  }

  export type SectorZoneUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    type_entite?: VocabularyUpdateOneRequiredWithoutSectorsNestedInput
    parent?: SectorZoneUpdateOneWithoutChildrenNestedInput
    children?: SectorZoneUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_entite_id?: StringFieldUpdateOperationsInput | string
    parent_id?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    children?: SectorZoneUncheckedUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneCreateManyInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_entite_id: string
    parent_id?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type SectorZoneUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type SectorZoneUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_entite_id?: StringFieldUpdateOperationsInput | string
    parent_id?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type UuidFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedUuidFilter<$PrismaModel> | string
  }

  export type StringFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringFilter<$PrismaModel> | string
  }

  export type StringNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringNullableFilter<$PrismaModel> | string | null
  }

  export type EnumGeneralParameterValueTypeFilter<$PrismaModel = never> = {
    equals?: $Enums.GeneralParameterValueType | EnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    in?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    notIn?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    not?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel> | $Enums.GeneralParameterValueType
  }

  export type DecimalNullableFilter<$PrismaModel = never> = {
    equals?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel> | null
    in?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    notIn?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    lt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    lte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    not?: NestedDecimalNullableFilter<$PrismaModel> | Decimal | DecimalJsLike | number | string | null
  }

  export type BoolFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolFilter<$PrismaModel> | boolean
  }

  export type DateTimeFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeFilter<$PrismaModel> | Date | string
  }

  export type IntFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntFilter<$PrismaModel> | number
  }

  export type SortOrderInput = {
    sort: SortOrder
    nulls?: NullsOrder
  }

  export type GeneralParameterTenant_idCodeCompoundUniqueInput = {
    tenant_id: string
    code: string
  }

  export type GeneralParameterCountOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_valeur?: SortOrder
    valeur_numerique?: SortOrder
    valeur_string?: SortOrder
    modifiable?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type GeneralParameterAvgOrderByAggregateInput = {
    valeur_numerique?: SortOrder
    version_lock?: SortOrder
  }

  export type GeneralParameterMaxOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_valeur?: SortOrder
    valeur_numerique?: SortOrder
    valeur_string?: SortOrder
    modifiable?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type GeneralParameterMinOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_valeur?: SortOrder
    valeur_numerique?: SortOrder
    valeur_string?: SortOrder
    modifiable?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type GeneralParameterSumOrderByAggregateInput = {
    valeur_numerique?: SortOrder
    version_lock?: SortOrder
  }

  export type UuidWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedUuidWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type StringWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type StringNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type EnumGeneralParameterValueTypeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.GeneralParameterValueType | EnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    in?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    notIn?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    not?: NestedEnumGeneralParameterValueTypeWithAggregatesFilter<$PrismaModel> | $Enums.GeneralParameterValueType
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel>
    _max?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel>
  }

  export type DecimalNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel> | null
    in?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    notIn?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    lt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    lte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    not?: NestedDecimalNullableWithAggregatesFilter<$PrismaModel> | Decimal | DecimalJsLike | number | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _avg?: NestedDecimalNullableFilter<$PrismaModel>
    _sum?: NestedDecimalNullableFilter<$PrismaModel>
    _min?: NestedDecimalNullableFilter<$PrismaModel>
    _max?: NestedDecimalNullableFilter<$PrismaModel>
  }

  export type BoolWithAggregatesFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolWithAggregatesFilter<$PrismaModel> | boolean
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedBoolFilter<$PrismaModel>
    _max?: NestedBoolFilter<$PrismaModel>
  }

  export type DateTimeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeWithAggregatesFilter<$PrismaModel> | Date | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedDateTimeFilter<$PrismaModel>
    _max?: NestedDateTimeFilter<$PrismaModel>
  }

  export type IntWithAggregatesFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntWithAggregatesFilter<$PrismaModel> | number
    _count?: NestedIntFilter<$PrismaModel>
    _avg?: NestedFloatFilter<$PrismaModel>
    _sum?: NestedIntFilter<$PrismaModel>
    _min?: NestedIntFilter<$PrismaModel>
    _max?: NestedIntFilter<$PrismaModel>
  }

  export type VocabularyListRelationFilter = {
    every?: VocabularyWhereInput
    some?: VocabularyWhereInput
    none?: VocabularyWhereInput
  }

  export type VocabularyOrderByRelationAggregateInput = {
    _count?: SortOrder
  }

  export type VocabularyTypeTenant_idCodeCompoundUniqueInput = {
    tenant_id: string
    code: string
  }

  export type VocabularyTypeCountOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    is_hierarchical?: SortOrder
    is_system?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyTypeAvgOrderByAggregateInput = {
    version_lock?: SortOrder
  }

  export type VocabularyTypeMaxOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    is_hierarchical?: SortOrder
    is_system?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyTypeMinOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    is_hierarchical?: SortOrder
    is_system?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyTypeSumOrderByAggregateInput = {
    version_lock?: SortOrder
  }

  export type EnumActiveStatusFilter<$PrismaModel = never> = {
    equals?: $Enums.ActiveStatus | EnumActiveStatusFieldRefInput<$PrismaModel>
    in?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumActiveStatusFilter<$PrismaModel> | $Enums.ActiveStatus
  }

  export type VocabularyTypeScalarRelationFilter = {
    is?: VocabularyTypeWhereInput
    isNot?: VocabularyTypeWhereInput
  }

  export type VocabularyHierarchyListRelationFilter = {
    every?: VocabularyHierarchyWhereInput
    some?: VocabularyHierarchyWhereInput
    none?: VocabularyHierarchyWhereInput
  }

  export type SectorZoneListRelationFilter = {
    every?: SectorZoneWhereInput
    some?: SectorZoneWhereInput
    none?: SectorZoneWhereInput
  }

  export type VocabularyHierarchyOrderByRelationAggregateInput = {
    _count?: SortOrder
  }

  export type SectorZoneOrderByRelationAggregateInput = {
    _count?: SortOrder
  }

  export type VocabularyTenant_idType_vocabulaire_idCodeCompoundUniqueInput = {
    tenant_id: string
    type_vocabulaire_id: string
    code: string
  }

  export type VocabularyCountOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    type_vocabulaire_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    ordre_affichage?: SortOrder
    statut?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyAvgOrderByAggregateInput = {
    ordre_affichage?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyMaxOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    type_vocabulaire_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    ordre_affichage?: SortOrder
    statut?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularyMinOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    type_vocabulaire_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    ordre_affichage?: SortOrder
    statut?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type VocabularySumOrderByAggregateInput = {
    ordre_affichage?: SortOrder
    version_lock?: SortOrder
  }

  export type EnumActiveStatusWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.ActiveStatus | EnumActiveStatusFieldRefInput<$PrismaModel>
    in?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumActiveStatusWithAggregatesFilter<$PrismaModel> | $Enums.ActiveStatus
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumActiveStatusFilter<$PrismaModel>
    _max?: NestedEnumActiveStatusFilter<$PrismaModel>
  }

  export type VocabularyScalarRelationFilter = {
    is?: VocabularyWhereInput
    isNot?: VocabularyWhereInput
  }

  export type VocabularyHierarchyTenant_idParent_vocabulaire_idChild_vocabulaire_idCompoundUniqueInput = {
    tenant_id: string
    parent_vocabulaire_id: string
    child_vocabulaire_id: string
  }

  export type VocabularyHierarchyCountOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    parent_vocabulaire_id?: SortOrder
    child_vocabulaire_id?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
  }

  export type VocabularyHierarchyMaxOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    parent_vocabulaire_id?: SortOrder
    child_vocabulaire_id?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
  }

  export type VocabularyHierarchyMinOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    parent_vocabulaire_id?: SortOrder
    child_vocabulaire_id?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
  }

  export type UuidNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedUuidNullableFilter<$PrismaModel> | string | null
  }

  export type SectorZoneNullableScalarRelationFilter = {
    is?: SectorZoneWhereInput | null
    isNot?: SectorZoneWhereInput | null
  }

  export type SectorZoneTenant_idCodeCompoundUniqueInput = {
    tenant_id: string
    code: string
  }

  export type SectorZoneCountOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_entite_id?: SortOrder
    parent_id?: SortOrder
    path?: SortOrder
    responsable_user_id?: SortOrder
    statut?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type SectorZoneAvgOrderByAggregateInput = {
    version_lock?: SortOrder
  }

  export type SectorZoneMaxOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_entite_id?: SortOrder
    parent_id?: SortOrder
    path?: SortOrder
    responsable_user_id?: SortOrder
    statut?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type SectorZoneMinOrderByAggregateInput = {
    id?: SortOrder
    tenant_id?: SortOrder
    code?: SortOrder
    libelle_fr?: SortOrder
    libelle_ar?: SortOrder
    type_entite_id?: SortOrder
    parent_id?: SortOrder
    path?: SortOrder
    responsable_user_id?: SortOrder
    statut?: SortOrder
    description?: SortOrder
    created_at?: SortOrder
    created_by?: SortOrder
    updated_at?: SortOrder
    updated_by?: SortOrder
    version_lock?: SortOrder
  }

  export type SectorZoneSumOrderByAggregateInput = {
    version_lock?: SortOrder
  }

  export type UuidNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedUuidNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type StringFieldUpdateOperationsInput = {
    set?: string
  }

  export type NullableStringFieldUpdateOperationsInput = {
    set?: string | null
  }

  export type EnumGeneralParameterValueTypeFieldUpdateOperationsInput = {
    set?: $Enums.GeneralParameterValueType
  }

  export type NullableDecimalFieldUpdateOperationsInput = {
    set?: Decimal | DecimalJsLike | number | string | null
    increment?: Decimal | DecimalJsLike | number | string
    decrement?: Decimal | DecimalJsLike | number | string
    multiply?: Decimal | DecimalJsLike | number | string
    divide?: Decimal | DecimalJsLike | number | string
  }

  export type BoolFieldUpdateOperationsInput = {
    set?: boolean
  }

  export type DateTimeFieldUpdateOperationsInput = {
    set?: Date | string
  }

  export type IntFieldUpdateOperationsInput = {
    set?: number
    increment?: number
    decrement?: number
    multiply?: number
    divide?: number
  }

  export type VocabularyCreateNestedManyWithoutVocabulary_typeInput = {
    create?: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput> | VocabularyCreateWithoutVocabulary_typeInput[] | VocabularyUncheckedCreateWithoutVocabulary_typeInput[]
    connectOrCreate?: VocabularyCreateOrConnectWithoutVocabulary_typeInput | VocabularyCreateOrConnectWithoutVocabulary_typeInput[]
    createMany?: VocabularyCreateManyVocabulary_typeInputEnvelope
    connect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
  }

  export type VocabularyUncheckedCreateNestedManyWithoutVocabulary_typeInput = {
    create?: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput> | VocabularyCreateWithoutVocabulary_typeInput[] | VocabularyUncheckedCreateWithoutVocabulary_typeInput[]
    connectOrCreate?: VocabularyCreateOrConnectWithoutVocabulary_typeInput | VocabularyCreateOrConnectWithoutVocabulary_typeInput[]
    createMany?: VocabularyCreateManyVocabulary_typeInputEnvelope
    connect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
  }

  export type VocabularyUpdateManyWithoutVocabulary_typeNestedInput = {
    create?: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput> | VocabularyCreateWithoutVocabulary_typeInput[] | VocabularyUncheckedCreateWithoutVocabulary_typeInput[]
    connectOrCreate?: VocabularyCreateOrConnectWithoutVocabulary_typeInput | VocabularyCreateOrConnectWithoutVocabulary_typeInput[]
    upsert?: VocabularyUpsertWithWhereUniqueWithoutVocabulary_typeInput | VocabularyUpsertWithWhereUniqueWithoutVocabulary_typeInput[]
    createMany?: VocabularyCreateManyVocabulary_typeInputEnvelope
    set?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    disconnect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    delete?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    connect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    update?: VocabularyUpdateWithWhereUniqueWithoutVocabulary_typeInput | VocabularyUpdateWithWhereUniqueWithoutVocabulary_typeInput[]
    updateMany?: VocabularyUpdateManyWithWhereWithoutVocabulary_typeInput | VocabularyUpdateManyWithWhereWithoutVocabulary_typeInput[]
    deleteMany?: VocabularyScalarWhereInput | VocabularyScalarWhereInput[]
  }

  export type VocabularyUncheckedUpdateManyWithoutVocabulary_typeNestedInput = {
    create?: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput> | VocabularyCreateWithoutVocabulary_typeInput[] | VocabularyUncheckedCreateWithoutVocabulary_typeInput[]
    connectOrCreate?: VocabularyCreateOrConnectWithoutVocabulary_typeInput | VocabularyCreateOrConnectWithoutVocabulary_typeInput[]
    upsert?: VocabularyUpsertWithWhereUniqueWithoutVocabulary_typeInput | VocabularyUpsertWithWhereUniqueWithoutVocabulary_typeInput[]
    createMany?: VocabularyCreateManyVocabulary_typeInputEnvelope
    set?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    disconnect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    delete?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    connect?: VocabularyWhereUniqueInput | VocabularyWhereUniqueInput[]
    update?: VocabularyUpdateWithWhereUniqueWithoutVocabulary_typeInput | VocabularyUpdateWithWhereUniqueWithoutVocabulary_typeInput[]
    updateMany?: VocabularyUpdateManyWithWhereWithoutVocabulary_typeInput | VocabularyUpdateManyWithWhereWithoutVocabulary_typeInput[]
    deleteMany?: VocabularyScalarWhereInput | VocabularyScalarWhereInput[]
  }

  export type VocabularyTypeCreateNestedOneWithoutVocabulariesInput = {
    create?: XOR<VocabularyTypeCreateWithoutVocabulariesInput, VocabularyTypeUncheckedCreateWithoutVocabulariesInput>
    connectOrCreate?: VocabularyTypeCreateOrConnectWithoutVocabulariesInput
    connect?: VocabularyTypeWhereUniqueInput
  }

  export type VocabularyHierarchyCreateNestedManyWithoutParentInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput> | VocabularyHierarchyCreateWithoutParentInput[] | VocabularyHierarchyUncheckedCreateWithoutParentInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutParentInput | VocabularyHierarchyCreateOrConnectWithoutParentInput[]
    createMany?: VocabularyHierarchyCreateManyParentInputEnvelope
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
  }

  export type VocabularyHierarchyCreateNestedManyWithoutChildInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput> | VocabularyHierarchyCreateWithoutChildInput[] | VocabularyHierarchyUncheckedCreateWithoutChildInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutChildInput | VocabularyHierarchyCreateOrConnectWithoutChildInput[]
    createMany?: VocabularyHierarchyCreateManyChildInputEnvelope
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
  }

  export type SectorZoneCreateNestedManyWithoutType_entiteInput = {
    create?: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput> | SectorZoneCreateWithoutType_entiteInput[] | SectorZoneUncheckedCreateWithoutType_entiteInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutType_entiteInput | SectorZoneCreateOrConnectWithoutType_entiteInput[]
    createMany?: SectorZoneCreateManyType_entiteInputEnvelope
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
  }

  export type VocabularyHierarchyUncheckedCreateNestedManyWithoutParentInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput> | VocabularyHierarchyCreateWithoutParentInput[] | VocabularyHierarchyUncheckedCreateWithoutParentInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutParentInput | VocabularyHierarchyCreateOrConnectWithoutParentInput[]
    createMany?: VocabularyHierarchyCreateManyParentInputEnvelope
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
  }

  export type VocabularyHierarchyUncheckedCreateNestedManyWithoutChildInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput> | VocabularyHierarchyCreateWithoutChildInput[] | VocabularyHierarchyUncheckedCreateWithoutChildInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutChildInput | VocabularyHierarchyCreateOrConnectWithoutChildInput[]
    createMany?: VocabularyHierarchyCreateManyChildInputEnvelope
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
  }

  export type SectorZoneUncheckedCreateNestedManyWithoutType_entiteInput = {
    create?: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput> | SectorZoneCreateWithoutType_entiteInput[] | SectorZoneUncheckedCreateWithoutType_entiteInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutType_entiteInput | SectorZoneCreateOrConnectWithoutType_entiteInput[]
    createMany?: SectorZoneCreateManyType_entiteInputEnvelope
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
  }

  export type EnumActiveStatusFieldUpdateOperationsInput = {
    set?: $Enums.ActiveStatus
  }

  export type VocabularyTypeUpdateOneRequiredWithoutVocabulariesNestedInput = {
    create?: XOR<VocabularyTypeCreateWithoutVocabulariesInput, VocabularyTypeUncheckedCreateWithoutVocabulariesInput>
    connectOrCreate?: VocabularyTypeCreateOrConnectWithoutVocabulariesInput
    upsert?: VocabularyTypeUpsertWithoutVocabulariesInput
    connect?: VocabularyTypeWhereUniqueInput
    update?: XOR<XOR<VocabularyTypeUpdateToOneWithWhereWithoutVocabulariesInput, VocabularyTypeUpdateWithoutVocabulariesInput>, VocabularyTypeUncheckedUpdateWithoutVocabulariesInput>
  }

  export type VocabularyHierarchyUpdateManyWithoutParentNestedInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput> | VocabularyHierarchyCreateWithoutParentInput[] | VocabularyHierarchyUncheckedCreateWithoutParentInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutParentInput | VocabularyHierarchyCreateOrConnectWithoutParentInput[]
    upsert?: VocabularyHierarchyUpsertWithWhereUniqueWithoutParentInput | VocabularyHierarchyUpsertWithWhereUniqueWithoutParentInput[]
    createMany?: VocabularyHierarchyCreateManyParentInputEnvelope
    set?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    disconnect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    delete?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    update?: VocabularyHierarchyUpdateWithWhereUniqueWithoutParentInput | VocabularyHierarchyUpdateWithWhereUniqueWithoutParentInput[]
    updateMany?: VocabularyHierarchyUpdateManyWithWhereWithoutParentInput | VocabularyHierarchyUpdateManyWithWhereWithoutParentInput[]
    deleteMany?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
  }

  export type VocabularyHierarchyUpdateManyWithoutChildNestedInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput> | VocabularyHierarchyCreateWithoutChildInput[] | VocabularyHierarchyUncheckedCreateWithoutChildInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutChildInput | VocabularyHierarchyCreateOrConnectWithoutChildInput[]
    upsert?: VocabularyHierarchyUpsertWithWhereUniqueWithoutChildInput | VocabularyHierarchyUpsertWithWhereUniqueWithoutChildInput[]
    createMany?: VocabularyHierarchyCreateManyChildInputEnvelope
    set?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    disconnect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    delete?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    update?: VocabularyHierarchyUpdateWithWhereUniqueWithoutChildInput | VocabularyHierarchyUpdateWithWhereUniqueWithoutChildInput[]
    updateMany?: VocabularyHierarchyUpdateManyWithWhereWithoutChildInput | VocabularyHierarchyUpdateManyWithWhereWithoutChildInput[]
    deleteMany?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
  }

  export type SectorZoneUpdateManyWithoutType_entiteNestedInput = {
    create?: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput> | SectorZoneCreateWithoutType_entiteInput[] | SectorZoneUncheckedCreateWithoutType_entiteInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutType_entiteInput | SectorZoneCreateOrConnectWithoutType_entiteInput[]
    upsert?: SectorZoneUpsertWithWhereUniqueWithoutType_entiteInput | SectorZoneUpsertWithWhereUniqueWithoutType_entiteInput[]
    createMany?: SectorZoneCreateManyType_entiteInputEnvelope
    set?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    disconnect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    delete?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    update?: SectorZoneUpdateWithWhereUniqueWithoutType_entiteInput | SectorZoneUpdateWithWhereUniqueWithoutType_entiteInput[]
    updateMany?: SectorZoneUpdateManyWithWhereWithoutType_entiteInput | SectorZoneUpdateManyWithWhereWithoutType_entiteInput[]
    deleteMany?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
  }

  export type VocabularyHierarchyUncheckedUpdateManyWithoutParentNestedInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput> | VocabularyHierarchyCreateWithoutParentInput[] | VocabularyHierarchyUncheckedCreateWithoutParentInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutParentInput | VocabularyHierarchyCreateOrConnectWithoutParentInput[]
    upsert?: VocabularyHierarchyUpsertWithWhereUniqueWithoutParentInput | VocabularyHierarchyUpsertWithWhereUniqueWithoutParentInput[]
    createMany?: VocabularyHierarchyCreateManyParentInputEnvelope
    set?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    disconnect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    delete?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    update?: VocabularyHierarchyUpdateWithWhereUniqueWithoutParentInput | VocabularyHierarchyUpdateWithWhereUniqueWithoutParentInput[]
    updateMany?: VocabularyHierarchyUpdateManyWithWhereWithoutParentInput | VocabularyHierarchyUpdateManyWithWhereWithoutParentInput[]
    deleteMany?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
  }

  export type VocabularyHierarchyUncheckedUpdateManyWithoutChildNestedInput = {
    create?: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput> | VocabularyHierarchyCreateWithoutChildInput[] | VocabularyHierarchyUncheckedCreateWithoutChildInput[]
    connectOrCreate?: VocabularyHierarchyCreateOrConnectWithoutChildInput | VocabularyHierarchyCreateOrConnectWithoutChildInput[]
    upsert?: VocabularyHierarchyUpsertWithWhereUniqueWithoutChildInput | VocabularyHierarchyUpsertWithWhereUniqueWithoutChildInput[]
    createMany?: VocabularyHierarchyCreateManyChildInputEnvelope
    set?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    disconnect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    delete?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    connect?: VocabularyHierarchyWhereUniqueInput | VocabularyHierarchyWhereUniqueInput[]
    update?: VocabularyHierarchyUpdateWithWhereUniqueWithoutChildInput | VocabularyHierarchyUpdateWithWhereUniqueWithoutChildInput[]
    updateMany?: VocabularyHierarchyUpdateManyWithWhereWithoutChildInput | VocabularyHierarchyUpdateManyWithWhereWithoutChildInput[]
    deleteMany?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
  }

  export type SectorZoneUncheckedUpdateManyWithoutType_entiteNestedInput = {
    create?: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput> | SectorZoneCreateWithoutType_entiteInput[] | SectorZoneUncheckedCreateWithoutType_entiteInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutType_entiteInput | SectorZoneCreateOrConnectWithoutType_entiteInput[]
    upsert?: SectorZoneUpsertWithWhereUniqueWithoutType_entiteInput | SectorZoneUpsertWithWhereUniqueWithoutType_entiteInput[]
    createMany?: SectorZoneCreateManyType_entiteInputEnvelope
    set?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    disconnect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    delete?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    update?: SectorZoneUpdateWithWhereUniqueWithoutType_entiteInput | SectorZoneUpdateWithWhereUniqueWithoutType_entiteInput[]
    updateMany?: SectorZoneUpdateManyWithWhereWithoutType_entiteInput | SectorZoneUpdateManyWithWhereWithoutType_entiteInput[]
    deleteMany?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
  }

  export type VocabularyCreateNestedOneWithoutChild_linksInput = {
    create?: XOR<VocabularyCreateWithoutChild_linksInput, VocabularyUncheckedCreateWithoutChild_linksInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutChild_linksInput
    connect?: VocabularyWhereUniqueInput
  }

  export type VocabularyCreateNestedOneWithoutParent_linksInput = {
    create?: XOR<VocabularyCreateWithoutParent_linksInput, VocabularyUncheckedCreateWithoutParent_linksInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutParent_linksInput
    connect?: VocabularyWhereUniqueInput
  }

  export type VocabularyUpdateOneRequiredWithoutChild_linksNestedInput = {
    create?: XOR<VocabularyCreateWithoutChild_linksInput, VocabularyUncheckedCreateWithoutChild_linksInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutChild_linksInput
    upsert?: VocabularyUpsertWithoutChild_linksInput
    connect?: VocabularyWhereUniqueInput
    update?: XOR<XOR<VocabularyUpdateToOneWithWhereWithoutChild_linksInput, VocabularyUpdateWithoutChild_linksInput>, VocabularyUncheckedUpdateWithoutChild_linksInput>
  }

  export type VocabularyUpdateOneRequiredWithoutParent_linksNestedInput = {
    create?: XOR<VocabularyCreateWithoutParent_linksInput, VocabularyUncheckedCreateWithoutParent_linksInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutParent_linksInput
    upsert?: VocabularyUpsertWithoutParent_linksInput
    connect?: VocabularyWhereUniqueInput
    update?: XOR<XOR<VocabularyUpdateToOneWithWhereWithoutParent_linksInput, VocabularyUpdateWithoutParent_linksInput>, VocabularyUncheckedUpdateWithoutParent_linksInput>
  }

  export type VocabularyCreateNestedOneWithoutSectorsInput = {
    create?: XOR<VocabularyCreateWithoutSectorsInput, VocabularyUncheckedCreateWithoutSectorsInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutSectorsInput
    connect?: VocabularyWhereUniqueInput
  }

  export type SectorZoneCreateNestedOneWithoutChildrenInput = {
    create?: XOR<SectorZoneCreateWithoutChildrenInput, SectorZoneUncheckedCreateWithoutChildrenInput>
    connectOrCreate?: SectorZoneCreateOrConnectWithoutChildrenInput
    connect?: SectorZoneWhereUniqueInput
  }

  export type SectorZoneCreateNestedManyWithoutParentInput = {
    create?: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput> | SectorZoneCreateWithoutParentInput[] | SectorZoneUncheckedCreateWithoutParentInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutParentInput | SectorZoneCreateOrConnectWithoutParentInput[]
    createMany?: SectorZoneCreateManyParentInputEnvelope
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
  }

  export type SectorZoneUncheckedCreateNestedManyWithoutParentInput = {
    create?: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput> | SectorZoneCreateWithoutParentInput[] | SectorZoneUncheckedCreateWithoutParentInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutParentInput | SectorZoneCreateOrConnectWithoutParentInput[]
    createMany?: SectorZoneCreateManyParentInputEnvelope
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
  }

  export type VocabularyUpdateOneRequiredWithoutSectorsNestedInput = {
    create?: XOR<VocabularyCreateWithoutSectorsInput, VocabularyUncheckedCreateWithoutSectorsInput>
    connectOrCreate?: VocabularyCreateOrConnectWithoutSectorsInput
    upsert?: VocabularyUpsertWithoutSectorsInput
    connect?: VocabularyWhereUniqueInput
    update?: XOR<XOR<VocabularyUpdateToOneWithWhereWithoutSectorsInput, VocabularyUpdateWithoutSectorsInput>, VocabularyUncheckedUpdateWithoutSectorsInput>
  }

  export type SectorZoneUpdateOneWithoutChildrenNestedInput = {
    create?: XOR<SectorZoneCreateWithoutChildrenInput, SectorZoneUncheckedCreateWithoutChildrenInput>
    connectOrCreate?: SectorZoneCreateOrConnectWithoutChildrenInput
    upsert?: SectorZoneUpsertWithoutChildrenInput
    disconnect?: SectorZoneWhereInput | boolean
    delete?: SectorZoneWhereInput | boolean
    connect?: SectorZoneWhereUniqueInput
    update?: XOR<XOR<SectorZoneUpdateToOneWithWhereWithoutChildrenInput, SectorZoneUpdateWithoutChildrenInput>, SectorZoneUncheckedUpdateWithoutChildrenInput>
  }

  export type SectorZoneUpdateManyWithoutParentNestedInput = {
    create?: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput> | SectorZoneCreateWithoutParentInput[] | SectorZoneUncheckedCreateWithoutParentInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutParentInput | SectorZoneCreateOrConnectWithoutParentInput[]
    upsert?: SectorZoneUpsertWithWhereUniqueWithoutParentInput | SectorZoneUpsertWithWhereUniqueWithoutParentInput[]
    createMany?: SectorZoneCreateManyParentInputEnvelope
    set?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    disconnect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    delete?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    update?: SectorZoneUpdateWithWhereUniqueWithoutParentInput | SectorZoneUpdateWithWhereUniqueWithoutParentInput[]
    updateMany?: SectorZoneUpdateManyWithWhereWithoutParentInput | SectorZoneUpdateManyWithWhereWithoutParentInput[]
    deleteMany?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
  }

  export type SectorZoneUncheckedUpdateManyWithoutParentNestedInput = {
    create?: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput> | SectorZoneCreateWithoutParentInput[] | SectorZoneUncheckedCreateWithoutParentInput[]
    connectOrCreate?: SectorZoneCreateOrConnectWithoutParentInput | SectorZoneCreateOrConnectWithoutParentInput[]
    upsert?: SectorZoneUpsertWithWhereUniqueWithoutParentInput | SectorZoneUpsertWithWhereUniqueWithoutParentInput[]
    createMany?: SectorZoneCreateManyParentInputEnvelope
    set?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    disconnect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    delete?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    connect?: SectorZoneWhereUniqueInput | SectorZoneWhereUniqueInput[]
    update?: SectorZoneUpdateWithWhereUniqueWithoutParentInput | SectorZoneUpdateWithWhereUniqueWithoutParentInput[]
    updateMany?: SectorZoneUpdateManyWithWhereWithoutParentInput | SectorZoneUpdateManyWithWhereWithoutParentInput[]
    deleteMany?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
  }

  export type NestedUuidFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedUuidFilter<$PrismaModel> | string
  }

  export type NestedStringFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringFilter<$PrismaModel> | string
  }

  export type NestedStringNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringNullableFilter<$PrismaModel> | string | null
  }

  export type NestedEnumGeneralParameterValueTypeFilter<$PrismaModel = never> = {
    equals?: $Enums.GeneralParameterValueType | EnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    in?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    notIn?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    not?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel> | $Enums.GeneralParameterValueType
  }

  export type NestedDecimalNullableFilter<$PrismaModel = never> = {
    equals?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel> | null
    in?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    notIn?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    lt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    lte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    not?: NestedDecimalNullableFilter<$PrismaModel> | Decimal | DecimalJsLike | number | string | null
  }

  export type NestedBoolFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolFilter<$PrismaModel> | boolean
  }

  export type NestedDateTimeFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeFilter<$PrismaModel> | Date | string
  }

  export type NestedIntFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntFilter<$PrismaModel> | number
  }

  export type NestedUuidWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedUuidWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type NestedStringWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type NestedStringNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type NestedIntNullableFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel> | null
    in?: number[] | ListIntFieldRefInput<$PrismaModel> | null
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel> | null
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntNullableFilter<$PrismaModel> | number | null
  }

  export type NestedEnumGeneralParameterValueTypeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.GeneralParameterValueType | EnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    in?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    notIn?: $Enums.GeneralParameterValueType[] | ListEnumGeneralParameterValueTypeFieldRefInput<$PrismaModel>
    not?: NestedEnumGeneralParameterValueTypeWithAggregatesFilter<$PrismaModel> | $Enums.GeneralParameterValueType
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel>
    _max?: NestedEnumGeneralParameterValueTypeFilter<$PrismaModel>
  }

  export type NestedDecimalNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel> | null
    in?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    notIn?: Decimal[] | DecimalJsLike[] | number[] | string[] | ListDecimalFieldRefInput<$PrismaModel> | null
    lt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    lte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gt?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    gte?: Decimal | DecimalJsLike | number | string | DecimalFieldRefInput<$PrismaModel>
    not?: NestedDecimalNullableWithAggregatesFilter<$PrismaModel> | Decimal | DecimalJsLike | number | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _avg?: NestedDecimalNullableFilter<$PrismaModel>
    _sum?: NestedDecimalNullableFilter<$PrismaModel>
    _min?: NestedDecimalNullableFilter<$PrismaModel>
    _max?: NestedDecimalNullableFilter<$PrismaModel>
  }

  export type NestedBoolWithAggregatesFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolWithAggregatesFilter<$PrismaModel> | boolean
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedBoolFilter<$PrismaModel>
    _max?: NestedBoolFilter<$PrismaModel>
  }

  export type NestedDateTimeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeWithAggregatesFilter<$PrismaModel> | Date | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedDateTimeFilter<$PrismaModel>
    _max?: NestedDateTimeFilter<$PrismaModel>
  }

  export type NestedIntWithAggregatesFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntWithAggregatesFilter<$PrismaModel> | number
    _count?: NestedIntFilter<$PrismaModel>
    _avg?: NestedFloatFilter<$PrismaModel>
    _sum?: NestedIntFilter<$PrismaModel>
    _min?: NestedIntFilter<$PrismaModel>
    _max?: NestedIntFilter<$PrismaModel>
  }

  export type NestedFloatFilter<$PrismaModel = never> = {
    equals?: number | FloatFieldRefInput<$PrismaModel>
    in?: number[] | ListFloatFieldRefInput<$PrismaModel>
    notIn?: number[] | ListFloatFieldRefInput<$PrismaModel>
    lt?: number | FloatFieldRefInput<$PrismaModel>
    lte?: number | FloatFieldRefInput<$PrismaModel>
    gt?: number | FloatFieldRefInput<$PrismaModel>
    gte?: number | FloatFieldRefInput<$PrismaModel>
    not?: NestedFloatFilter<$PrismaModel> | number
  }

  export type NestedEnumActiveStatusFilter<$PrismaModel = never> = {
    equals?: $Enums.ActiveStatus | EnumActiveStatusFieldRefInput<$PrismaModel>
    in?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumActiveStatusFilter<$PrismaModel> | $Enums.ActiveStatus
  }

  export type NestedEnumActiveStatusWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.ActiveStatus | EnumActiveStatusFieldRefInput<$PrismaModel>
    in?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.ActiveStatus[] | ListEnumActiveStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumActiveStatusWithAggregatesFilter<$PrismaModel> | $Enums.ActiveStatus
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumActiveStatusFilter<$PrismaModel>
    _max?: NestedEnumActiveStatusFilter<$PrismaModel>
  }

  export type NestedUuidNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedUuidNullableFilter<$PrismaModel> | string | null
  }

  export type NestedUuidNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedUuidNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type VocabularyCreateWithoutVocabulary_typeInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    child_links?: VocabularyHierarchyCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyCreateNestedManyWithoutChildInput
    sectors?: SectorZoneCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyUncheckedCreateWithoutVocabulary_typeInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    child_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutChildInput
    sectors?: SectorZoneUncheckedCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyCreateOrConnectWithoutVocabulary_typeInput = {
    where: VocabularyWhereUniqueInput
    create: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput>
  }

  export type VocabularyCreateManyVocabulary_typeInputEnvelope = {
    data: VocabularyCreateManyVocabulary_typeInput | VocabularyCreateManyVocabulary_typeInput[]
    skipDuplicates?: boolean
  }

  export type VocabularyUpsertWithWhereUniqueWithoutVocabulary_typeInput = {
    where: VocabularyWhereUniqueInput
    update: XOR<VocabularyUpdateWithoutVocabulary_typeInput, VocabularyUncheckedUpdateWithoutVocabulary_typeInput>
    create: XOR<VocabularyCreateWithoutVocabulary_typeInput, VocabularyUncheckedCreateWithoutVocabulary_typeInput>
  }

  export type VocabularyUpdateWithWhereUniqueWithoutVocabulary_typeInput = {
    where: VocabularyWhereUniqueInput
    data: XOR<VocabularyUpdateWithoutVocabulary_typeInput, VocabularyUncheckedUpdateWithoutVocabulary_typeInput>
  }

  export type VocabularyUpdateManyWithWhereWithoutVocabulary_typeInput = {
    where: VocabularyScalarWhereInput
    data: XOR<VocabularyUpdateManyMutationInput, VocabularyUncheckedUpdateManyWithoutVocabulary_typeInput>
  }

  export type VocabularyScalarWhereInput = {
    AND?: VocabularyScalarWhereInput | VocabularyScalarWhereInput[]
    OR?: VocabularyScalarWhereInput[]
    NOT?: VocabularyScalarWhereInput | VocabularyScalarWhereInput[]
    id?: UuidFilter<"Vocabulary"> | string
    tenant_id?: UuidFilter<"Vocabulary"> | string
    type_vocabulaire_id?: UuidFilter<"Vocabulary"> | string
    code?: StringFilter<"Vocabulary"> | string
    libelle_fr?: StringFilter<"Vocabulary"> | string
    libelle_ar?: StringNullableFilter<"Vocabulary"> | string | null
    ordre_affichage?: IntFilter<"Vocabulary"> | number
    statut?: EnumActiveStatusFilter<"Vocabulary"> | $Enums.ActiveStatus
    created_at?: DateTimeFilter<"Vocabulary"> | Date | string
    created_by?: UuidFilter<"Vocabulary"> | string
    updated_at?: DateTimeFilter<"Vocabulary"> | Date | string
    updated_by?: UuidFilter<"Vocabulary"> | string
    version_lock?: IntFilter<"Vocabulary"> | number
  }

  export type VocabularyTypeCreateWithoutVocabulariesInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyTypeUncheckedCreateWithoutVocabulariesInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    is_hierarchical?: boolean
    is_system?: boolean
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyTypeCreateOrConnectWithoutVocabulariesInput = {
    where: VocabularyTypeWhereUniqueInput
    create: XOR<VocabularyTypeCreateWithoutVocabulariesInput, VocabularyTypeUncheckedCreateWithoutVocabulariesInput>
  }

  export type VocabularyHierarchyCreateWithoutParentInput = {
    id?: string
    tenant_id: string
    created_at?: Date | string
    created_by: string
    child: VocabularyCreateNestedOneWithoutParent_linksInput
  }

  export type VocabularyHierarchyUncheckedCreateWithoutParentInput = {
    id?: string
    tenant_id: string
    child_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type VocabularyHierarchyCreateOrConnectWithoutParentInput = {
    where: VocabularyHierarchyWhereUniqueInput
    create: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput>
  }

  export type VocabularyHierarchyCreateManyParentInputEnvelope = {
    data: VocabularyHierarchyCreateManyParentInput | VocabularyHierarchyCreateManyParentInput[]
    skipDuplicates?: boolean
  }

  export type VocabularyHierarchyCreateWithoutChildInput = {
    id?: string
    tenant_id: string
    created_at?: Date | string
    created_by: string
    parent: VocabularyCreateNestedOneWithoutChild_linksInput
  }

  export type VocabularyHierarchyUncheckedCreateWithoutChildInput = {
    id?: string
    tenant_id: string
    parent_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type VocabularyHierarchyCreateOrConnectWithoutChildInput = {
    where: VocabularyHierarchyWhereUniqueInput
    create: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput>
  }

  export type VocabularyHierarchyCreateManyChildInputEnvelope = {
    data: VocabularyHierarchyCreateManyChildInput | VocabularyHierarchyCreateManyChildInput[]
    skipDuplicates?: boolean
  }

  export type SectorZoneCreateWithoutType_entiteInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    parent?: SectorZoneCreateNestedOneWithoutChildrenInput
    children?: SectorZoneCreateNestedManyWithoutParentInput
  }

  export type SectorZoneUncheckedCreateWithoutType_entiteInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    parent_id?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    children?: SectorZoneUncheckedCreateNestedManyWithoutParentInput
  }

  export type SectorZoneCreateOrConnectWithoutType_entiteInput = {
    where: SectorZoneWhereUniqueInput
    create: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput>
  }

  export type SectorZoneCreateManyType_entiteInputEnvelope = {
    data: SectorZoneCreateManyType_entiteInput | SectorZoneCreateManyType_entiteInput[]
    skipDuplicates?: boolean
  }

  export type VocabularyTypeUpsertWithoutVocabulariesInput = {
    update: XOR<VocabularyTypeUpdateWithoutVocabulariesInput, VocabularyTypeUncheckedUpdateWithoutVocabulariesInput>
    create: XOR<VocabularyTypeCreateWithoutVocabulariesInput, VocabularyTypeUncheckedCreateWithoutVocabulariesInput>
    where?: VocabularyTypeWhereInput
  }

  export type VocabularyTypeUpdateToOneWithWhereWithoutVocabulariesInput = {
    where?: VocabularyTypeWhereInput
    data: XOR<VocabularyTypeUpdateWithoutVocabulariesInput, VocabularyTypeUncheckedUpdateWithoutVocabulariesInput>
  }

  export type VocabularyTypeUpdateWithoutVocabulariesInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyTypeUncheckedUpdateWithoutVocabulariesInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    is_hierarchical?: BoolFieldUpdateOperationsInput | boolean
    is_system?: BoolFieldUpdateOperationsInput | boolean
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyHierarchyUpsertWithWhereUniqueWithoutParentInput = {
    where: VocabularyHierarchyWhereUniqueInput
    update: XOR<VocabularyHierarchyUpdateWithoutParentInput, VocabularyHierarchyUncheckedUpdateWithoutParentInput>
    create: XOR<VocabularyHierarchyCreateWithoutParentInput, VocabularyHierarchyUncheckedCreateWithoutParentInput>
  }

  export type VocabularyHierarchyUpdateWithWhereUniqueWithoutParentInput = {
    where: VocabularyHierarchyWhereUniqueInput
    data: XOR<VocabularyHierarchyUpdateWithoutParentInput, VocabularyHierarchyUncheckedUpdateWithoutParentInput>
  }

  export type VocabularyHierarchyUpdateManyWithWhereWithoutParentInput = {
    where: VocabularyHierarchyScalarWhereInput
    data: XOR<VocabularyHierarchyUpdateManyMutationInput, VocabularyHierarchyUncheckedUpdateManyWithoutParentInput>
  }

  export type VocabularyHierarchyScalarWhereInput = {
    AND?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
    OR?: VocabularyHierarchyScalarWhereInput[]
    NOT?: VocabularyHierarchyScalarWhereInput | VocabularyHierarchyScalarWhereInput[]
    id?: UuidFilter<"VocabularyHierarchy"> | string
    tenant_id?: UuidFilter<"VocabularyHierarchy"> | string
    parent_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    child_vocabulaire_id?: UuidFilter<"VocabularyHierarchy"> | string
    created_at?: DateTimeFilter<"VocabularyHierarchy"> | Date | string
    created_by?: UuidFilter<"VocabularyHierarchy"> | string
  }

  export type VocabularyHierarchyUpsertWithWhereUniqueWithoutChildInput = {
    where: VocabularyHierarchyWhereUniqueInput
    update: XOR<VocabularyHierarchyUpdateWithoutChildInput, VocabularyHierarchyUncheckedUpdateWithoutChildInput>
    create: XOR<VocabularyHierarchyCreateWithoutChildInput, VocabularyHierarchyUncheckedCreateWithoutChildInput>
  }

  export type VocabularyHierarchyUpdateWithWhereUniqueWithoutChildInput = {
    where: VocabularyHierarchyWhereUniqueInput
    data: XOR<VocabularyHierarchyUpdateWithoutChildInput, VocabularyHierarchyUncheckedUpdateWithoutChildInput>
  }

  export type VocabularyHierarchyUpdateManyWithWhereWithoutChildInput = {
    where: VocabularyHierarchyScalarWhereInput
    data: XOR<VocabularyHierarchyUpdateManyMutationInput, VocabularyHierarchyUncheckedUpdateManyWithoutChildInput>
  }

  export type SectorZoneUpsertWithWhereUniqueWithoutType_entiteInput = {
    where: SectorZoneWhereUniqueInput
    update: XOR<SectorZoneUpdateWithoutType_entiteInput, SectorZoneUncheckedUpdateWithoutType_entiteInput>
    create: XOR<SectorZoneCreateWithoutType_entiteInput, SectorZoneUncheckedCreateWithoutType_entiteInput>
  }

  export type SectorZoneUpdateWithWhereUniqueWithoutType_entiteInput = {
    where: SectorZoneWhereUniqueInput
    data: XOR<SectorZoneUpdateWithoutType_entiteInput, SectorZoneUncheckedUpdateWithoutType_entiteInput>
  }

  export type SectorZoneUpdateManyWithWhereWithoutType_entiteInput = {
    where: SectorZoneScalarWhereInput
    data: XOR<SectorZoneUpdateManyMutationInput, SectorZoneUncheckedUpdateManyWithoutType_entiteInput>
  }

  export type SectorZoneScalarWhereInput = {
    AND?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
    OR?: SectorZoneScalarWhereInput[]
    NOT?: SectorZoneScalarWhereInput | SectorZoneScalarWhereInput[]
    id?: UuidFilter<"SectorZone"> | string
    tenant_id?: UuidFilter<"SectorZone"> | string
    code?: StringFilter<"SectorZone"> | string
    libelle_fr?: StringFilter<"SectorZone"> | string
    libelle_ar?: StringNullableFilter<"SectorZone"> | string | null
    type_entite_id?: UuidFilter<"SectorZone"> | string
    parent_id?: UuidNullableFilter<"SectorZone"> | string | null
    path?: StringFilter<"SectorZone"> | string
    responsable_user_id?: UuidNullableFilter<"SectorZone"> | string | null
    statut?: EnumActiveStatusFilter<"SectorZone"> | $Enums.ActiveStatus
    description?: StringNullableFilter<"SectorZone"> | string | null
    created_at?: DateTimeFilter<"SectorZone"> | Date | string
    created_by?: UuidFilter<"SectorZone"> | string
    updated_at?: DateTimeFilter<"SectorZone"> | Date | string
    updated_by?: UuidFilter<"SectorZone"> | string
    version_lock?: IntFilter<"SectorZone"> | number
  }

  export type VocabularyCreateWithoutChild_linksInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabulary_type: VocabularyTypeCreateNestedOneWithoutVocabulariesInput
    parent_links?: VocabularyHierarchyCreateNestedManyWithoutChildInput
    sectors?: SectorZoneCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyUncheckedCreateWithoutChild_linksInput = {
    id?: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    parent_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutChildInput
    sectors?: SectorZoneUncheckedCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyCreateOrConnectWithoutChild_linksInput = {
    where: VocabularyWhereUniqueInput
    create: XOR<VocabularyCreateWithoutChild_linksInput, VocabularyUncheckedCreateWithoutChild_linksInput>
  }

  export type VocabularyCreateWithoutParent_linksInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabulary_type: VocabularyTypeCreateNestedOneWithoutVocabulariesInput
    child_links?: VocabularyHierarchyCreateNestedManyWithoutParentInput
    sectors?: SectorZoneCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyUncheckedCreateWithoutParent_linksInput = {
    id?: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    child_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutParentInput
    sectors?: SectorZoneUncheckedCreateNestedManyWithoutType_entiteInput
  }

  export type VocabularyCreateOrConnectWithoutParent_linksInput = {
    where: VocabularyWhereUniqueInput
    create: XOR<VocabularyCreateWithoutParent_linksInput, VocabularyUncheckedCreateWithoutParent_linksInput>
  }

  export type VocabularyUpsertWithoutChild_linksInput = {
    update: XOR<VocabularyUpdateWithoutChild_linksInput, VocabularyUncheckedUpdateWithoutChild_linksInput>
    create: XOR<VocabularyCreateWithoutChild_linksInput, VocabularyUncheckedCreateWithoutChild_linksInput>
    where?: VocabularyWhereInput
  }

  export type VocabularyUpdateToOneWithWhereWithoutChild_linksInput = {
    where?: VocabularyWhereInput
    data: XOR<VocabularyUpdateWithoutChild_linksInput, VocabularyUncheckedUpdateWithoutChild_linksInput>
  }

  export type VocabularyUpdateWithoutChild_linksInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabulary_type?: VocabularyTypeUpdateOneRequiredWithoutVocabulariesNestedInput
    parent_links?: VocabularyHierarchyUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUncheckedUpdateWithoutChild_linksInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    type_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    parent_links?: VocabularyHierarchyUncheckedUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUncheckedUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUpsertWithoutParent_linksInput = {
    update: XOR<VocabularyUpdateWithoutParent_linksInput, VocabularyUncheckedUpdateWithoutParent_linksInput>
    create: XOR<VocabularyCreateWithoutParent_linksInput, VocabularyUncheckedCreateWithoutParent_linksInput>
    where?: VocabularyWhereInput
  }

  export type VocabularyUpdateToOneWithWhereWithoutParent_linksInput = {
    where?: VocabularyWhereInput
    data: XOR<VocabularyUpdateWithoutParent_linksInput, VocabularyUncheckedUpdateWithoutParent_linksInput>
  }

  export type VocabularyUpdateWithoutParent_linksInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabulary_type?: VocabularyTypeUpdateOneRequiredWithoutVocabulariesNestedInput
    child_links?: VocabularyHierarchyUpdateManyWithoutParentNestedInput
    sectors?: SectorZoneUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUncheckedUpdateWithoutParent_linksInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    type_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    child_links?: VocabularyHierarchyUncheckedUpdateManyWithoutParentNestedInput
    sectors?: SectorZoneUncheckedUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyCreateWithoutSectorsInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    vocabulary_type: VocabularyTypeCreateNestedOneWithoutVocabulariesInput
    child_links?: VocabularyHierarchyCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyCreateNestedManyWithoutChildInput
  }

  export type VocabularyUncheckedCreateWithoutSectorsInput = {
    id?: string
    tenant_id: string
    type_vocabulaire_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    child_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutParentInput
    parent_links?: VocabularyHierarchyUncheckedCreateNestedManyWithoutChildInput
  }

  export type VocabularyCreateOrConnectWithoutSectorsInput = {
    where: VocabularyWhereUniqueInput
    create: XOR<VocabularyCreateWithoutSectorsInput, VocabularyUncheckedCreateWithoutSectorsInput>
  }

  export type SectorZoneCreateWithoutChildrenInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    type_entite: VocabularyCreateNestedOneWithoutSectorsInput
    parent?: SectorZoneCreateNestedOneWithoutChildrenInput
  }

  export type SectorZoneUncheckedCreateWithoutChildrenInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_entite_id: string
    parent_id?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type SectorZoneCreateOrConnectWithoutChildrenInput = {
    where: SectorZoneWhereUniqueInput
    create: XOR<SectorZoneCreateWithoutChildrenInput, SectorZoneUncheckedCreateWithoutChildrenInput>
  }

  export type SectorZoneCreateWithoutParentInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    type_entite: VocabularyCreateNestedOneWithoutSectorsInput
    children?: SectorZoneCreateNestedManyWithoutParentInput
  }

  export type SectorZoneUncheckedCreateWithoutParentInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_entite_id: string
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
    children?: SectorZoneUncheckedCreateNestedManyWithoutParentInput
  }

  export type SectorZoneCreateOrConnectWithoutParentInput = {
    where: SectorZoneWhereUniqueInput
    create: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput>
  }

  export type SectorZoneCreateManyParentInputEnvelope = {
    data: SectorZoneCreateManyParentInput | SectorZoneCreateManyParentInput[]
    skipDuplicates?: boolean
  }

  export type VocabularyUpsertWithoutSectorsInput = {
    update: XOR<VocabularyUpdateWithoutSectorsInput, VocabularyUncheckedUpdateWithoutSectorsInput>
    create: XOR<VocabularyCreateWithoutSectorsInput, VocabularyUncheckedCreateWithoutSectorsInput>
    where?: VocabularyWhereInput
  }

  export type VocabularyUpdateToOneWithWhereWithoutSectorsInput = {
    where?: VocabularyWhereInput
    data: XOR<VocabularyUpdateWithoutSectorsInput, VocabularyUncheckedUpdateWithoutSectorsInput>
  }

  export type VocabularyUpdateWithoutSectorsInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    vocabulary_type?: VocabularyTypeUpdateOneRequiredWithoutVocabulariesNestedInput
    child_links?: VocabularyHierarchyUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUpdateManyWithoutChildNestedInput
  }

  export type VocabularyUncheckedUpdateWithoutSectorsInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    type_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    child_links?: VocabularyHierarchyUncheckedUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUncheckedUpdateManyWithoutChildNestedInput
  }

  export type SectorZoneUpsertWithoutChildrenInput = {
    update: XOR<SectorZoneUpdateWithoutChildrenInput, SectorZoneUncheckedUpdateWithoutChildrenInput>
    create: XOR<SectorZoneCreateWithoutChildrenInput, SectorZoneUncheckedCreateWithoutChildrenInput>
    where?: SectorZoneWhereInput
  }

  export type SectorZoneUpdateToOneWithWhereWithoutChildrenInput = {
    where?: SectorZoneWhereInput
    data: XOR<SectorZoneUpdateWithoutChildrenInput, SectorZoneUncheckedUpdateWithoutChildrenInput>
  }

  export type SectorZoneUpdateWithoutChildrenInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    type_entite?: VocabularyUpdateOneRequiredWithoutSectorsNestedInput
    parent?: SectorZoneUpdateOneWithoutChildrenNestedInput
  }

  export type SectorZoneUncheckedUpdateWithoutChildrenInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_entite_id?: StringFieldUpdateOperationsInput | string
    parent_id?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type SectorZoneUpsertWithWhereUniqueWithoutParentInput = {
    where: SectorZoneWhereUniqueInput
    update: XOR<SectorZoneUpdateWithoutParentInput, SectorZoneUncheckedUpdateWithoutParentInput>
    create: XOR<SectorZoneCreateWithoutParentInput, SectorZoneUncheckedCreateWithoutParentInput>
  }

  export type SectorZoneUpdateWithWhereUniqueWithoutParentInput = {
    where: SectorZoneWhereUniqueInput
    data: XOR<SectorZoneUpdateWithoutParentInput, SectorZoneUncheckedUpdateWithoutParentInput>
  }

  export type SectorZoneUpdateManyWithWhereWithoutParentInput = {
    where: SectorZoneScalarWhereInput
    data: XOR<SectorZoneUpdateManyMutationInput, SectorZoneUncheckedUpdateManyWithoutParentInput>
  }

  export type VocabularyCreateManyVocabulary_typeInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    ordre_affichage?: number
    statut?: $Enums.ActiveStatus
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyUpdateWithoutVocabulary_typeInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    child_links?: VocabularyHierarchyUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUncheckedUpdateWithoutVocabulary_typeInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    child_links?: VocabularyHierarchyUncheckedUpdateManyWithoutParentNestedInput
    parent_links?: VocabularyHierarchyUncheckedUpdateManyWithoutChildNestedInput
    sectors?: SectorZoneUncheckedUpdateManyWithoutType_entiteNestedInput
  }

  export type VocabularyUncheckedUpdateManyWithoutVocabulary_typeInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    ordre_affichage?: IntFieldUpdateOperationsInput | number
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type VocabularyHierarchyCreateManyParentInput = {
    id?: string
    tenant_id: string
    child_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type VocabularyHierarchyCreateManyChildInput = {
    id?: string
    tenant_id: string
    parent_vocabulaire_id: string
    created_at?: Date | string
    created_by: string
  }

  export type SectorZoneCreateManyType_entiteInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    parent_id?: string | null
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type VocabularyHierarchyUpdateWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    child?: VocabularyUpdateOneRequiredWithoutParent_linksNestedInput
  }

  export type VocabularyHierarchyUncheckedUpdateWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    child_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type VocabularyHierarchyUncheckedUpdateManyWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    child_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type VocabularyHierarchyUpdateWithoutChildInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    parent?: VocabularyUpdateOneRequiredWithoutChild_linksNestedInput
  }

  export type VocabularyHierarchyUncheckedUpdateWithoutChildInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    parent_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type VocabularyHierarchyUncheckedUpdateManyWithoutChildInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    parent_vocabulaire_id?: StringFieldUpdateOperationsInput | string
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
  }

  export type SectorZoneUpdateWithoutType_entiteInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    parent?: SectorZoneUpdateOneWithoutChildrenNestedInput
    children?: SectorZoneUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneUncheckedUpdateWithoutType_entiteInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    parent_id?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    children?: SectorZoneUncheckedUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneUncheckedUpdateManyWithoutType_entiteInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    parent_id?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }

  export type SectorZoneCreateManyParentInput = {
    id?: string
    tenant_id: string
    code: string
    libelle_fr: string
    libelle_ar?: string | null
    type_entite_id: string
    path: string
    responsable_user_id?: string | null
    statut?: $Enums.ActiveStatus
    description?: string | null
    created_at?: Date | string
    created_by: string
    updated_at?: Date | string
    updated_by: string
    version_lock?: number
  }

  export type SectorZoneUpdateWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    type_entite?: VocabularyUpdateOneRequiredWithoutSectorsNestedInput
    children?: SectorZoneUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneUncheckedUpdateWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_entite_id?: StringFieldUpdateOperationsInput | string
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
    children?: SectorZoneUncheckedUpdateManyWithoutParentNestedInput
  }

  export type SectorZoneUncheckedUpdateManyWithoutParentInput = {
    id?: StringFieldUpdateOperationsInput | string
    tenant_id?: StringFieldUpdateOperationsInput | string
    code?: StringFieldUpdateOperationsInput | string
    libelle_fr?: StringFieldUpdateOperationsInput | string
    libelle_ar?: NullableStringFieldUpdateOperationsInput | string | null
    type_entite_id?: StringFieldUpdateOperationsInput | string
    path?: StringFieldUpdateOperationsInput | string
    responsable_user_id?: NullableStringFieldUpdateOperationsInput | string | null
    statut?: EnumActiveStatusFieldUpdateOperationsInput | $Enums.ActiveStatus
    description?: NullableStringFieldUpdateOperationsInput | string | null
    created_at?: DateTimeFieldUpdateOperationsInput | Date | string
    created_by?: StringFieldUpdateOperationsInput | string
    updated_at?: DateTimeFieldUpdateOperationsInput | Date | string
    updated_by?: StringFieldUpdateOperationsInput | string
    version_lock?: IntFieldUpdateOperationsInput | number
  }



  /**
   * Batch Payload for updateMany & deleteMany & createMany
   */

  export type BatchPayload = {
    count: number
  }

  /**
   * DMMF
   */
  export const dmmf: runtime.BaseDMMF
}