import { analyzeNode } from "../engine/analyzeNode.mts"
import { BaseNode } from "../engine/BaseNode.mts"

type FocusColor =
	| "Red"
	| "Green"
	| "Yellow"
	| "Blue"
	| "Cyan"
	| "Magenta"
	| "Orange"
	| "Lime"
	| "Teal"
	| "Azure"
	| "Indigo"
	| "Pink"

type CoreColor =
	| "Inert"
	| Exclude<FocusColor, "Magenta" | "Pink">
	| "Active"
	| "Supercritical"

class PrismaNode extends BaseNode<PrismaNode> {
	constructor(
		public readonly focusColor: FocusColor,
		public readonly lastCoreColor: CoreColor,
		public readonly storedCapacitors: FocusColor[],
		public readonly stabilizersLeft?: bigint,
	) {
		super()
	}

	override isDestination() {
		return this.lastCoreColor === "Supercritical"
			&& this.storedCapacitors.length === 0
			&& this.focusColor === "Red"
	}

	override same(other: PrismaNode) {
		return other.focusColor === this.focusColor
			&& other.lastCoreColor === this.lastCoreColor
			&& other.storedCapacitors.toSorted().toString()
				=== this.storedCapacitors.toSorted().toString()
			&& other.stabilizersLeft === this.stabilizersLeft
	}

	override toString() {
		return `Focus: ${this.focusColor}\nHolding: ${this.lastCoreColor} Prismatic Core\nCapacitors: ${this.storedCapacitors}\n${this.stabilizersLeft} stabilizers left`
	}

	static readonly coreRecipes: [from: [FocusColor, CoreColor], to: [FocusColor, CoreColor]][] = [
		[["Red", "Inert"], ["Green", "Red"]],
		[["Yellow", "Red"], ["Red", "Yellow"]],
		[["Green", "Yellow"], ["Blue", "Green"]],
		[["Cyan", "Green"], ["Green", "Cyan"]],
		[["Blue", "Cyan"], ["Red", "Blue"]],
		[["Magenta", "Blue"], ["Blue", "Active"]],
		[["Orange", "Active"], ["Magenta", "Orange"]],
		[["Lime", "Orange"], ["Red", "Lime"]],
		[["Teal", "Lime"], ["Yellow", "Teal"]],
		[["Azure", "Teal"], ["Green", "Azure"]],
		[["Indigo", "Azure"], ["Cyan", "Indigo"]],
		[["Pink", "Indigo"], ["Blue", "Supercritical"]],
	]

	static readonly stabilizerRecipes: Record<FocusColor, FocusColor> = {
		Red: "Magenta",
		Magenta: "Red",
		Cyan: "Blue",
		Blue: "Cyan",
		Green: "Yellow",
		Yellow: "Green",
		Azure: "Blue",
		Indigo: "Blue",
		Teal: "Green",
		Lime: "Green",
		Orange: "Red",
		Pink: "Red",
	}

	/** Capacitor takes the color of focus */
	static readonly capacitorChargeRecipes: Partial<Record<FocusColor, FocusColor>> = {
		Cyan: "Red",
		Blue: "Yellow",
		Magenta: "Green",
		Red: "Cyan",
		Yellow: "Blue",
		Green: "Magenta",
	}

	/** Color of capacitor -> recipes[] */
	static readonly capacitorDischargeRecipes: Partial<
		Record<FocusColor, [from: FocusColor, to: FocusColor][]>
	> = {
		Red: [["Magenta", "Pink"], ["Yellow", "Orange"]],
		Yellow: [["Red", "Orange"], ["Green", "Lime"]],
		Green: [["Cyan", "Teal"], ["Yellow", "Lime"]],
		Cyan: [["Green", "Teal"], ["Blue", "Azure"]],
		Blue: [["Magenta", "Indigo"], ["Cyan", "Azure"]],
		Magenta: [["Blue", "Indigo"], ["Red", "Pink"]],
	}

	override *getChildStates(): Generator<
		[operation: string, child: PrismaNode],
		void,
		void
	> {
		const coreRecipeOutput = PrismaNode.coreRecipes.find(([[fromFocus, fromCore]]) =>
			fromFocus === this.focusColor && fromCore === this.lastCoreColor
		)?.[1]
		if (coreRecipeOutput) {
			yield [
				"Core",
				new PrismaNode(...coreRecipeOutput, this.storedCapacitors, this.stabilizersLeft),
			]
			return
		}

		if (this.stabilizersLeft === undefined || this.stabilizersLeft > 0n) {
			yield [
				"Stab",
				new PrismaNode(
					PrismaNode.stabilizerRecipes[this.focusColor],
					this.lastCoreColor,
					this.storedCapacitors,
					this.stabilizersLeft === undefined ? undefined : this.stabilizersLeft - 1n,
				),
			]
		}

		if (
			this.focusColor in PrismaNode.capacitorChargeRecipes
			&& !this.storedCapacitors.includes(this.focusColor) // Already have this one, not worth it
		) {
			yield [
				"()",
				new PrismaNode(
					PrismaNode.capacitorChargeRecipes[this.focusColor]!,
					this.lastCoreColor,
					this.storedCapacitors.concat(this.focusColor),
					this.stabilizersLeft,
				),
			]
		}

		for (const storedCapacitor of new Set(this.storedCapacitors)) {
			for (
				const [thisFocusColor, nextFocusColor]
					of PrismaNode.capacitorDischargeRecipes[storedCapacitor] ?? []
			) {
				if (thisFocusColor !== this.focusColor) continue
				yield [
					`(${storedCapacitor[0]})`,
					new PrismaNode(
						nextFocusColor,
						this.lastCoreColor,
						this.storedCapacitors.toSpliced(
							this.storedCapacitors.indexOf(storedCapacitor),
							1,
						),
						this.stabilizersLeft,
					),
				]
			}
		}
	}
}

using umlFile = await Deno.open("./prismac.puml", {
	write: true,
	create: true,
	truncate: true,
})

const [all, shortestPath] = await analyzeNode(
	new PrismaNode("Red", "Inert", [], 12n),
)

const destinationNodes = all.filter(({ base }) => base.isDestination())
console.log("Total of", destinationNodes.length, "reachable end configurations")

const umlTextStream = new TextEncoderStream()
umlTextStream.readable.pipeTo(umlFile.writable)

const umlText = umlTextStream.writable.getWriter()
await umlText.write("@startuml\n")

// Initialize nodes
for (const [i, node] of shortestPath.entries()) {
	await umlText.write(
		`state ${
			JSON.stringify(node.base.toString())
		} as N${i} ##[bold]${node.base.focusColor.toLowerCase()}\n`,
	)
}

for (const [i, node] of shortestPath.entries()) {
	for (const [label, child] of node.children) {
		const childI = shortestPath.indexOf(child)
		if (childI < 0) continue
		await umlText.write(
			`N${i} --> N${childI} : ${label}\n`,
		)
	}
}

await umlText.write("@enduml\n")
await umlText.close()
