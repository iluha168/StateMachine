Reflect.set(globalThis, "global", globalThis)

import type { BaseNode } from "./BaseNode.mts"

export const analyzeNode = async <N extends BaseNode<N>>(
	baseRoot: N,
	plantumlWriter?: WritableStream<Uint8Array>,
) => {
	const all: AnalyzedNode[] = []

	class AnalyzedNode {
		readonly children = new Map<string, AnalyzedNode>()

		cachedDistance: number = Infinity
		cachedDistanceFinal = false

		constructor(public readonly base: N) {
			if (base.isDestination()) {
				this.cachedDistance = 0
				this.cachedDistanceFinal = true
			}
			all.push(this)
			for (const [label, child] of base.getChildStates()) {
				// if (base.same(child)) continue
				const analyzedChild = all.find((node) => node.base.same(child))
					?? new AnalyzedNode(child)
				this.children.set(label, analyzedChild)
			}
		}

		/** Recalculates distance of this node and returns it */
		updateDistance(): typeof this.cachedDistance {
			if (this.cachedDistanceFinal)
				return this.cachedDistance

			// This node is only final if all children are final
			this.cachedDistanceFinal = this.children.values()
				.every((c) => c.cachedDistanceFinal)

			// Shortest child distance, plus 1 for this node
			return this.cachedDistance = 1 + Math.min.apply(
				null,
				this.children.values()
					.map((i) => i.cachedDistance)
					.toArray(),
			)
		}
	}

	console.debug("Creating graph...")
	const root = new AnalyzedNode(baseRoot)
	console.debug("Created:", all.length, "states")

	console.debug("Solving for shortest distance...")
	while (true) {
		const before = all.map((node) => node.updateDistance())
		const after = all.map((node) => node.updateDistance())
		if (before.every((n, i) => n === after[i])) break
	}
	console.log("Solved:", root.cachedDistance, "= min distance")

	const shortestPath = [root]
	if (isFinite(root.cachedDistance)) {
		// Solve for the actual shortest path
		const shortestPathLabels: string[] = []
		for (let step = root; step.cachedDistance !== 0;) {
			const [stepName, nextNode] = step.children.entries()
				.reduce((a, b) => a[1].cachedDistance < b[1].cachedDistance ? a : b)
			shortestPathLabels.push(stepName)
			shortestPath.push(nextNode)
			step = nextNode
		}
		console.log(
			`Shortest path (${shortestPathLabels.length} steps):`,
			shortestPathLabels.join(", "),
		)
	}

	// Render into plantuml
	if (plantumlWriter) {
		const umlTextStream = new TextEncoderStream()
		umlTextStream.readable.pipeTo(plantumlWriter)

		const umlText = umlTextStream.writable.getWriter()
		await umlText.write("@startuml\n")

		// Initialize nodes
		for (const [i, node] of all.entries()) {
			const d = node.cachedDistance * Math.floor(0xFF / root.cachedDistance)
			const r = d.toString(16).padStart(2, "0")
			const g = (0xFF - d).toString(16).padStart(2, "0")

			await umlText.write(
				`state ${JSON.stringify(node.base.toString())} as N${i} #${r}${g}00\n`,
			)
		}

		for (const [i, node] of all.entries()) {
			for (const [label, child] of node.children) {
				await umlText.write(
					`N${i} --> N${all.indexOf(child)} : ${label}\n`,
				)
			}
		}

		await umlText.write("@enduml\n")
		await umlText.close()
	}

	return [all, shortestPath] as const
}
