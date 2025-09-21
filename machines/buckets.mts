import { analyzeNode } from "../engine/analyzeNode.mts"
import { BaseNode } from "../engine/BaseNode.mts"

class BucketNode extends BaseNode<BucketNode> {
	readonly bucketA: number
	readonly bucketB: number

	constructor(
		bucketA: number,
		bucketB: number,
	) {
		super()
		this.bucketA = bucketA
		this.bucketB = bucketB
	}

	override isDestination() {
		return this.bucketB === 4
	}

	override same(other: BucketNode) {
		return other.bucketA === this.bucketA && other.bucketB === this.bucketB
	}

	override toString() {
		return `${this.bucketA}/3 ${this.bucketB}/5`
	}

	override *getChildStates(): Generator<
		[operation: string, child: BucketNode],
		void,
		void
	> {
		// Fill a bucket
		yield ["fill 3", new BucketNode(3, this.bucketB)]
		yield ["fill 5", new BucketNode(this.bucketA, 5)]

		// Empty a bucket
		yield ["empty 3", new BucketNode(0, this.bucketB)]
		yield ["empty 5", new BucketNode(this.bucketA, 0)]

		// Move between buckets
		const canMoveAB = Math.min(5 - this.bucketB, this.bucketA)
		yield [
			"3 -> 5",
			new BucketNode(this.bucketA - canMoveAB, this.bucketB + canMoveAB),
		]
		const canMoveBA = Math.min(3 - this.bucketA, this.bucketB)
		yield [
			"5 -> 3",
			new BucketNode(this.bucketA + canMoveBA, this.bucketB - canMoveBA),
		]
	}
}

using umlFile = await Deno.open("./buckets.puml", {
	write: true,
	create: true,
	truncate: true,
})

await analyzeNode(new BucketNode(0, 0), umlFile.writable)
