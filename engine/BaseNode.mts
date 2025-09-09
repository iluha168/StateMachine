export abstract class BaseNode<SubClass extends BaseNode<SubClass>> {
	/** Target state, dead end */
	abstract isDestination(): boolean

	/** Equality check */
	abstract same(other: SubClass): boolean

	abstract toString(): string

	abstract getChildStates(): Generator<
		[operation: string, child: SubClass],
		void,
		void
	>
}
