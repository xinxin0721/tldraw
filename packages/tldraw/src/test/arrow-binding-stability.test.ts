import { Mat, TLArrowShape, TLShapeId, Vec, createShapeId } from '@tldraw/editor'
import { getArrowInfo } from '../lib/shapes/arrow/getArrowInfo'
import { getArrowBindings } from '../lib/shapes/arrow/shared'
import { TestEditor } from './TestEditor'

let editor: TestEditor

const ids = {
	box1: createShapeId('box1'),
	box2: createShapeId('box2'),
	box3: createShapeId('box3'),
	frame1: createShapeId('frame1'),
	group1: createShapeId('group1'),
	arrow1: createShapeId('arrow1'),
}

beforeEach(() => {
	editor = new TestEditor()
	editor.selectAll().deleteShapes(editor.getSelectedShapeIds())
})

// ── Helpers ───────────────────────────────────────────────────────

// BOUND_ARROW_OFFSET(10) + stroke width + tolerance
const ENDPOINT_TOLERANCE = 16

function getArrowPagePoints(arrowId: TLShapeId) {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const transform = editor.getShapePageTransform(arrow)
	return {
		start: Mat.applyToPoint(transform, info.start.point),
		end: Mat.applyToPoint(transform, info.end.point),
		startHandle: Mat.applyToPoint(transform, info.start.handle),
		endHandle: Mat.applyToPoint(transform, info.end.handle),
		isValid: info.isValid,
	}
}

function distToShapeBorder(shapeId: TLShapeId, pagePoint: Vec): number {
	const localPoint = editor.getPointInShapeSpace(shapeId, pagePoint)
	const geometry = editor.getShapeGeometry(shapeId)
	const nearest = geometry.nearestPoint(localPoint)
	return Vec.Dist(nearest, localPoint)
}

function getShapePageCenter(shapeId: TLShapeId): Vec {
	const localCenter = editor.getShapeGeometry(shapeId).bounds.center
	return Mat.applyToPoint(editor.getShapePageTransform(shapeId), localCenter)
}

function setupBoundArrow(opts?: {
	bend?: number
	kind?: 'arc' | 'elbow'
	isPrecise?: boolean
	normalizedAnchor1?: { x: number; y: number }
	normalizedAnchor2?: { x: number; y: number }
	box1?: Partial<{ x: number; y: number; w: number; h: number; rotation: number }>
	box2?: Partial<{ x: number; y: number; w: number; h: number; rotation: number }>
}) {
	const bend = opts?.bend ?? 0
	const kind = opts?.kind ?? 'arc'
	const isPrecise = opts?.isPrecise ?? false
	const anchor1 = opts?.normalizedAnchor1 ?? { x: 0.5, y: 0.5 }
	const anchor2 = opts?.normalizedAnchor2 ?? { x: 0.5, y: 0.5 }
	const b1 = { x: 0, y: 0, w: 100, h: 100, rotation: 0, ...opts?.box1 }
	const b2 = { x: 300, y: 0, w: 100, h: 100, rotation: 0, ...opts?.box2 }

	editor.createShapes([
		{
			id: ids.box1,
			type: 'geo',
			x: b1.x,
			y: b1.y,
			rotation: b1.rotation,
			props: { w: b1.w, h: b1.h },
		},
		{
			id: ids.box2,
			type: 'geo',
			x: b2.x,
			y: b2.y,
			rotation: b2.rotation,
			props: { w: b2.w, h: b2.h },
		},
		{
			id: ids.arrow1,
			type: 'arrow',
			x: b1.x + b1.w / 2,
			y: b1.y + b1.h / 2,
			props: { bend, kind, start: { x: 0, y: 0 }, end: { x: 0, y: 0 } },
		},
	])

	editor.createBindings([
		{
			fromId: ids.arrow1,
			toId: ids.box1,
			type: 'arrow',
			props: { terminal: 'start', normalizedAnchor: anchor1, isExact: false, isPrecise },
		},
		{
			fromId: ids.arrow1,
			toId: ids.box2,
			type: 'arrow',
			props: { terminal: 'end', normalizedAnchor: anchor2, isExact: false, isPrecise },
		},
	])
}

function findDuplicatedArrow(): TLArrowShape {
	const allArrows = editor
		.getCurrentPageShapes()
		.filter((s) => s.type === 'arrow' && s.id !== ids.arrow1) as TLArrowShape[]
	expect(allArrows.length).toBe(1)
	return allArrows[0]
}

// ── Rotation ──────────────────────────────────────────────────────

describe('Arrow binding stability when rotating shapes', () => {
	it('start endpoint stays on shape border after rotating target shape', () => {
		setupBoundArrow()

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('end endpoint stays on shape border after rotating target shape', () => {
		setupBoundArrow()

		editor.rotateShapesBy([ids.box2], Math.PI / 2)

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('endpoints stay correct after rotating both bound shapes', () => {
		setupBoundArrow()

		editor.rotateShapesBy([ids.box1], Math.PI / 6)
		editor.rotateShapesBy([ids.box2], -Math.PI / 3)

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('precise binding anchor tracks rotation correctly', () => {
		setupBoundArrow({ isPrecise: true })

		const before = getArrowPagePoints(ids.arrow1)
		const center1 = getShapePageCenter(ids.box1)
		editor.rotateShapesBy([ids.box1], Math.PI / 2)

		const after = getArrowPagePoints(ids.arrow1)
		const expected = Vec.RotWith(before.startHandle, center1, Math.PI / 2)
		expect(Vec.Dist(after.startHandle, expected)).toBeLessThan(2)
	})

	it('non-square shape rotation preserves arrow endpoints', () => {
		setupBoundArrow({ box1: { w: 200, h: 50 } })

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const pts = getArrowPagePoints(ids.arrow1)
		expect(pts.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, pts.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, pts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})
})

// ── Group ─────────────────────────────────────────────────────────

describe('Arrow binding stability with groups', () => {
	it('endpoints remain correct after grouping bound shapes', () => {
		setupBoundArrow()

		const before = getArrowPagePoints(ids.arrow1)

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })

		const after = getArrowPagePoints(ids.arrow1)
		expect(Vec.Dist(before.start, after.start)).toBeLessThan(1)
		expect(Vec.Dist(before.end, after.end)).toBeLessThan(1)
	})

	it('endpoints remain correct after rotating a group', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })

		const before = getArrowPagePoints(ids.arrow1)
		editor.rotateShapesBy([ids.group1], Math.PI / 4)
		const after = getArrowPagePoints(ids.arrow1)

		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)

		const distBefore = Vec.Dist(before.start, before.end)
		const distAfter = Vec.Dist(after.start, after.end)
		expect(Math.abs(distBefore - distAfter)).toBeLessThan(2)
	})

	it('endpoints remain correct after moving a group', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })

		const before = getArrowPagePoints(ids.arrow1)

		const group = editor.getShape(ids.group1)!
		editor.updateShapes([{ id: ids.group1, type: 'group', x: group.x + 50, y: group.y + 50 }])

		const after = getArrowPagePoints(ids.arrow1)
		expect(Vec.Dist(after.start, Vec.Add(before.start, new Vec(50, 50)))).toBeLessThan(1)
		expect(Vec.Dist(after.end, Vec.Add(before.end, new Vec(50, 50)))).toBeLessThan(1)
	})
})

// ── Cross-group bindings ──────────────────────────────────────────

describe('Arrow binding stability across group boundaries', () => {
	it('rotating group with cross-boundary arrow keeps endpoints correct', () => {
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
		])

		editor.select(ids.box1)
		editor.groupShapes([ids.box1], { groupId: ids.group1 })

		editor.createShapes([{ id: ids.arrow1, type: 'arrow', x: 50, y: 50 }])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.rotateShapesBy([ids.group1], Math.PI / 4)

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('moving group with cross-boundary arrow keeps endpoints correct', () => {
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box3, type: 'geo', x: 0, y: 150, props: { w: 100, h: 100 } },
		])

		editor.select(ids.box1, ids.box3)
		editor.groupShapes([ids.box1, ids.box3], { groupId: ids.group1 })

		editor.createShapes([{ id: ids.arrow1, type: 'arrow', x: 50, y: 50 }])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const group = editor.getShape(ids.group1)!
		editor.updateShapes([{ id: ids.group1, type: 'group', x: group.x + 100, y: group.y + 50 }])

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})
})

// ── Frame ─────────────────────────────────────────────────────────

describe('Arrow binding stability with frames', () => {
	it('arrow bound to shapes inside a frame stays correct when frame moves', () => {
		editor.createShapes([
			{ id: ids.frame1, type: 'frame', x: 0, y: 0, props: { w: 500, h: 300 } },
			{ id: ids.box1, type: 'geo', x: 10, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 60, y: 60 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.updateShapes([{ id: ids.frame1, type: 'frame', x: 100, y: 100 }])

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('rotating shape inside frame preserves arrow endpoints', () => {
		editor.createShapes([
			{ id: ids.frame1, type: 'frame', x: 0, y: 0, props: { w: 600, h: 300 } },
			{ id: ids.box1, type: 'geo', x: 10, y: 50, parentId: ids.frame1, props: { w: 200, h: 50 } },
			{ id: ids.box2, type: 'geo', x: 400, y: 50, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 110, y: 75 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.rotateShapesBy([ids.box1], Math.PI / 6)

		const pts = getArrowPagePoints(ids.arrow1)
		expect(pts.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, pts.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, pts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})
})

// ── Duplicate ─────────────────────────────────────────────────────

describe('Arrow binding stability when duplicating', () => {
	it('duplicated arrow has correct binding positions', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		const dupArrow = findDuplicatedArrow()
		const dupBindings = getArrowBindings(editor, dupArrow)
		expect(dupBindings.start).toBeDefined()
		expect(dupBindings.end).toBeDefined()

		const dupPts = getArrowPagePoints(dupArrow.id)
		expect(dupPts.isValid).toBe(true)
		expect(distToShapeBorder(dupBindings.start!.toId, dupPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(dupBindings.end!.toId, dupPts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('duplicated arrow preserves endpoints after rotating source shape', () => {
		setupBoundArrow()
		editor.rotateShapesBy([ids.box1], Math.PI / 3)

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		const dupArrow = findDuplicatedArrow()
		const dupBindings = getArrowBindings(editor, dupArrow)
		const dupPts = getArrowPagePoints(dupArrow.id)
		expect(dupPts.isValid).toBe(true)
		expect(distToShapeBorder(dupBindings.start!.toId, dupPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(dupBindings.end!.toId, dupPts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('duplicated rotated group preserves binding positions', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 4)

		const before = getArrowPagePoints(ids.arrow1)

		editor.select(ids.group1)
		editor.duplicateShapes([ids.group1])

		const dupArrow = findDuplicatedArrow()
		const dupBindings = getArrowBindings(editor, dupArrow)
		expect(dupBindings.start).toBeDefined()
		expect(dupBindings.end).toBeDefined()

		const dupPts = getArrowPagePoints(dupArrow.id)
		expect(dupPts.isValid).toBe(true)

		const origDist = Vec.Dist(before.start, before.end)
		const dupDist = Vec.Dist(dupPts.start, dupPts.end)
		expect(Math.abs(origDist - dupDist)).toBeLessThan(2)
	})
})

// ── Copy/Paste ────────────────────────────────────────────────────

describe('Arrow binding stability with copy/paste', () => {
	it('pasted arrow+shapes have correct binding positions', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.copy()
		editor.paste()

		const pastedArrow = findDuplicatedArrow()
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeDefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)
		expect(distToShapeBorder(pastedBindings.start!.toId, pastedPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(pastedBindings.end!.toId, pastedPts.end)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
	})

	it('pasting rotated group preserves arrow binding positions', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 4)

		const before = getArrowPagePoints(ids.arrow1)

		editor.select(ids.group1)
		editor.copy()
		editor.paste()

		const pastedArrow = findDuplicatedArrow()
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeDefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)

		const origDist = Vec.Dist(before.start, before.end)
		const pastedDist = Vec.Dist(pastedPts.start, pastedPts.end)
		expect(Math.abs(origDist - pastedDist)).toBeLessThan(2)
		expect(distToShapeBorder(pastedBindings.start!.toId, pastedPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(pastedBindings.end!.toId, pastedPts.end)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
	})

	it('pasting only arrow+one shape bakes correct endpoint for the missing shape', () => {
		setupBoundArrow()
		const beforePts = getArrowPagePoints(ids.arrow1)

		editor.select(ids.box1, ids.arrow1)
		editor.copy()
		editor.paste()

		const pastedArrow = findDuplicatedArrow()
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeUndefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)

		const origDist = Vec.Dist(beforePts.start, beforePts.end)
		const pastedDist = Vec.Dist(pastedPts.start, pastedPts.end)
		expect(Math.abs(origDist - pastedDist)).toBeLessThan(5)
	})
})

// ── Elbow arrows ──────────────────────────────────────────────────

describe('Arrow binding stability with elbow arrows', () => {
	it('elbow arrow endpoints stay on borders after rotating target', () => {
		setupBoundArrow({ kind: 'elbow' })

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const after = getArrowPagePoints(ids.arrow1)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('elbow arrow stays correct after grouping and rotating', () => {
		setupBoundArrow({ kind: 'elbow' })

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 4)

		const pts = getArrowPagePoints(ids.arrow1)
		expect(pts.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, pts.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, pts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('elbow arrow copy/paste of rotated group', () => {
		setupBoundArrow({ kind: 'elbow' })

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 4)

		editor.select(ids.group1)
		editor.copy()
		editor.paste()

		const pastedArrow = findDuplicatedArrow()
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeDefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)
		expect(distToShapeBorder(pastedBindings.start!.toId, pastedPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(pastedBindings.end!.toId, pastedPts.end)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
	})
})

// ── Curved arrows ─────────────────────────────────────────────────

describe('Arrow binding stability with curved arrows', () => {
	it('curved arrow endpoints stay on borders after rotating target', () => {
		setupBoundArrow({ bend: 50 })

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const pts = getArrowPagePoints(ids.arrow1)
		expect(pts.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, pts.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, pts.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('curved arrow copy/paste of rotated group preserves endpoint distance', () => {
		setupBoundArrow({ bend: 80 })

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 3)

		const before = getArrowPagePoints(ids.arrow1)

		editor.select(ids.group1)
		editor.copy()
		editor.paste()

		const pastedArrow = findDuplicatedArrow()
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeDefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)
		expect(distToShapeBorder(pastedBindings.start!.toId, pastedPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(pastedBindings.end!.toId, pastedPts.end)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)

		const origDist = Vec.Dist(before.start, before.end)
		const pastedDist = Vec.Dist(pastedPts.start, pastedPts.end)
		expect(Math.abs(origDist - pastedDist)).toBeLessThan(2)
	})
})

// ── Interactive binding ───────────────────────────────────────────

describe('Arrow binding stability with interactive arrow creation', () => {
	it('arrow created by dragging stays correct after rotating target', () => {
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
		])

		editor.setCurrentTool('arrow')
		editor.pointerDown(50, 50)
		editor.pointerMove(350, 50)
		editor.pointerUp(350, 50)

		const arrowId = editor.getOnlySelectedShape()!.id
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(arrowId)!)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const after = getArrowPagePoints(arrowId)
		expect(after.isValid).toBe(true)
		expect(distToShapeBorder(ids.box1, after.start)).toBeLessThan(ENDPOINT_TOLERANCE)
		expect(distToShapeBorder(ids.box2, after.end)).toBeLessThan(ENDPOINT_TOLERANCE)
	})

	it('interactive arrow survives group + rotate + paste flow', () => {
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
		])

		editor.setCurrentTool('arrow')
		editor.pointerDown(50, 50)
		editor.pointerMove(350, 50)
		editor.pointerUp(350, 50)
		const arrowId = editor.getOnlySelectedShape()!.id

		editor.selectAll()
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })
		editor.rotateShapesBy([ids.group1], Math.PI / 6)

		const before = getArrowPagePoints(arrowId)

		editor.select(ids.group1)
		editor.copy()
		editor.paste()

		const allArrows = editor
			.getCurrentPageShapes()
			.filter((s) => s.type === 'arrow' && s.id !== arrowId) as TLArrowShape[]
		expect(allArrows.length).toBe(1)
		const pastedArrow = allArrows[0]
		const pastedBindings = getArrowBindings(editor, pastedArrow)
		expect(pastedBindings.start).toBeDefined()
		expect(pastedBindings.end).toBeDefined()

		const pastedPts = getArrowPagePoints(pastedArrow.id)
		expect(pastedPts.isValid).toBe(true)
		expect(distToShapeBorder(pastedBindings.start!.toId, pastedPts.start)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)
		expect(distToShapeBorder(pastedBindings.end!.toId, pastedPts.end)).toBeLessThan(
			ENDPOINT_TOLERANCE
		)

		const origDist = Vec.Dist(before.start, before.end)
		const pastedDist = Vec.Dist(pastedPts.start, pastedPts.end)
		expect(Math.abs(origDist - pastedDist)).toBeLessThan(2)
	})
})

// ── Label ─────────────────────────────────────────────────────────

describe('Arrow label position stability', () => {
	const richText = {
		type: 'doc',
		content: [{ type: 'paragraph', content: [{ type: 'text', text: 'test' }] }],
	}

	it('label stays centered after rotating bound shape', () => {
		setupBoundArrow()
		editor.updateShapes([
			{ id: ids.arrow1, type: 'arrow', props: { richText, labelPosition: 0.5 } },
		])

		editor.rotateShapesBy([ids.box1], Math.PI / 4)

		const arrowAfter = editor.getShape<TLArrowShape>(ids.arrow1)!
		expect(arrowAfter.props.labelPosition).toBe(0.5)
		expect(getArrowInfo(editor, arrowAfter)!.isValid).toBe(true)
	})

	it('label stays centered after moving group', () => {
		setupBoundArrow()
		editor.updateShapes([
			{ id: ids.arrow1, type: 'arrow', props: { richText, labelPosition: 0.5 } },
		])

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds(), { groupId: ids.group1 })

		const group = editor.getShape(ids.group1)!
		editor.updateShapes([{ id: ids.group1, type: 'group', x: group.x + 100, y: group.y + 100 }])

		const arrowAfter = editor.getShape<TLArrowShape>(ids.arrow1)!
		expect(arrowAfter.props.labelPosition).toBe(0.5)
		expect(getArrowInfo(editor, arrowAfter)!.isValid).toBe(true)
	})
})
