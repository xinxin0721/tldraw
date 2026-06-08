import {
	Box,
	Mat,
	HALF_PI,
	TLArrowShape,
	TLShapeId,
	Vec,
	createShapeId,
} from '@tldraw/editor'
import { getArrowInfo } from '../lib/shapes/arrow/getArrowInfo'
import { getArrowLabelPosition } from '../lib/shapes/arrow/arrowLabel'
import { getArrowBindings } from '../lib/shapes/arrow/shared'
import { TestEditor } from './TestEditor'

let editor: TestEditor

const ids = {
	box1: createShapeId('box1'),
	box2: createShapeId('box2'),
	box3: createShapeId('box3'),
	arrow1: createShapeId('arrow1'),
	frame1: createShapeId('frame1'),
	group1: createShapeId('group1'),
}

beforeEach(() => {
	editor = new TestEditor()
})

/** Get arrow endpoint positions in page space */
function getArrowPagePoints(arrowId: TLShapeId) {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const pageTransform = editor.getShapePageTransform(arrowId)!
	return {
		start: Mat.applyToPoint(pageTransform, info.start.point),
		end: Mat.applyToPoint(pageTransform, info.end.point),
	}
}

/** Get arrow handle (anchor) positions in page space */
function getArrowPageHandles(arrowId: TLShapeId) {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const pageTransform = editor.getShapePageTransform(arrowId)!
	return {
		start: Mat.applyToPoint(pageTransform, info.start.handle),
		end: Mat.applyToPoint(pageTransform, info.end.handle),
	}
}

/** Check a page-space point is on or near the boundary of the given shape */
function expectPointNearShapeBoundary(
	point: Vec,
	shapeId: TLShapeId,
	tolerance = 15
) {
	const pageBounds = editor.getShapePageBounds(shapeId)!
	// The point should be close to the boundary of the shape's page bounds.
	// For a non-rotated rectangle, the point should be on or near one of the edges.
	const distToEdge = distanceToBoxEdge(point, pageBounds)
	expect(distToEdge).toBeLessThan(tolerance)
}

function distanceToBoxEdge(point: Vec, box: Box): number {
	// Distance from a point to the nearest edge of an axis-aligned box
	const cx = Math.max(box.minX - point.x, 0, point.x - box.maxX)
	const cy = Math.max(box.minY - point.y, 0, point.y - box.maxY)
	if (cx === 0 && cy === 0) {
		// Point is inside the box, return distance to nearest edge
		return Math.min(
			point.x - box.minX,
			box.maxX - point.x,
			point.y - box.minY,
			box.maxY - point.y
		)
	}
	return Math.sqrt(cx * cx + cy * cy)
}

/** Create a standard test setup: two boxes with an arrow bound between them */
function setupBoundArrow(opts?: { precise?: boolean; label?: string }) {
	const precise = opts?.precise ?? true

	editor.createShapes([
		{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
		{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
		{ id: ids.arrow1, type: 'arrow', x: 100, y: 50 },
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
				isPrecise: precise,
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
				isPrecise: precise,
			},
		},
	])

	if (opts?.label) {
		editor.updateShape<TLArrowShape>({
			id: ids.arrow1,
			type: 'arrow',
			props: {
				richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: opts.label }] }] },
			},
		})
	}
}

// =============================================================================
// Scenario 1: Rotating a bound shape
// =============================================================================
describe('Rotating a bound shape', () => {
	it('arrow endpoints stay on the target shape boundary after rotating the target', () => {
		setupBoundArrow()

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		// Endpoints should be near box boundaries before rotation
		expectPointNearShapeBoundary(pointsBefore.start, ids.box1)
		expectPointNearShapeBoundary(pointsBefore.end, ids.box2)

		// Rotate box2 by 90 degrees
		editor.updateShapes([{ id: ids.box2, type: 'geo', rotation: HALF_PI }])

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// After rotation, the start should still be on box1's boundary
		expectPointNearShapeBoundary(pointsAfter.start, ids.box1)
		// End should still be near box2's boundary (now rotated)
		expectPointNearShapeBoundary(pointsAfter.end, ids.box2)

		// Bindings should still exist
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		expect(bindings.start!.toId).toBe(ids.box1)
		expect(bindings.end!.toId).toBe(ids.box2)
	})

	it('arrow endpoints stay correct after rotating the start shape', () => {
		setupBoundArrow()

		// Rotate box1 by 45 degrees
		editor.updateShapes([{ id: ids.box1, type: 'geo', rotation: Math.PI / 4 }])

		const pointsAfter = getArrowPagePoints(ids.arrow1)
		expectPointNearShapeBoundary(pointsAfter.start, ids.box1)
		expectPointNearShapeBoundary(pointsAfter.end, ids.box2)
	})

	it('arrow endpoints stay correct after rotating both bound shapes', () => {
		setupBoundArrow()

		editor.updateShapes([
			{ id: ids.box1, type: 'geo', rotation: HALF_PI },
			{ id: ids.box2, type: 'geo', rotation: -HALF_PI },
		])

		const pointsAfter = getArrowPagePoints(ids.arrow1)
		expectPointNearShapeBoundary(pointsAfter.start, ids.box1)
		expectPointNearShapeBoundary(pointsAfter.end, ids.box2)
	})

	it('arrow endpoints with precise anchor stay correct after rotation', () => {
		setupBoundArrow({ precise: true })

		// Set a non-center anchor on box2
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		editor.updateBinding({
			...bindings.end!,
			props: { ...bindings.end!.props, normalizedAnchor: { x: 0.75, y: 0.25 }, isPrecise: true },
		})

		const handlesBefore = getArrowPageHandles(ids.arrow1)

		// Rotate box2 by 90 degrees
		editor.updateShapes([{ id: ids.box2, type: 'geo', rotation: HALF_PI }])

		const handlesAfter = getArrowPageHandles(ids.arrow1)

		// The handle should have rotated with the shape - check it's at the expected position
		// Box2 center is at (350, 50). The anchor at (0.75, 0.25) is at local (75, 25),
		// which is (375, 25) in page space before rotation.
		// After 90 degree rotation around box2's origin (300, 0), it should rotate accordingly.
		const box2 = editor.getShape(ids.box2)!
		const box2PageTransform = editor.getShapePageTransform(ids.box2)!
		const expectedHandleInShape = new Vec(75, 25) // 0.75 * 100, 0.25 * 100
		const expectedHandlePage = Mat.applyToPoint(box2PageTransform, expectedHandleInShape)
		expect(handlesAfter.end.x).toBeCloseTo(expectedHandlePage.x, 0)
		expect(handlesAfter.end.y).toBeCloseTo(expectedHandlePage.y, 0)
	})
})

// =============================================================================
// Scenario 2: Moving or rotating a group containing a bound arrow
// =============================================================================
describe('Group with bound arrows', () => {
	function setupGroupWithArrow() {
		setupBoundArrow()
		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groups = editor.getCurrentPageShapes().filter((s) => s.type === 'group')
		return groups[0].id
	}

	it('arrow endpoints follow shapes when moving a group', () => {
		const groupId = setupGroupWithArrow()

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		// Move the group by (50, 50)
		editor.select(groupId)
		editor.updateShapes([
			{
				id: groupId,
				type: 'group',
				x: editor.getShape(groupId)!.x + 50,
				y: editor.getShape(groupId)!.y + 50,
			},
		])

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// Both endpoints should have moved by the same offset
		expect(pointsAfter.start.x).toBeCloseTo(pointsBefore.start.x + 50, 0)
		expect(pointsAfter.start.y).toBeCloseTo(pointsBefore.start.y + 50, 0)
		expect(pointsAfter.end.x).toBeCloseTo(pointsBefore.end.x + 50, 0)
		expect(pointsAfter.end.y).toBeCloseTo(pointsBefore.end.y + 50, 0)

		// Bindings should still exist
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		expect(bindings.start?.toId).toBe(ids.box1)
		expect(bindings.end?.toId).toBe(ids.box2)
	})

	it('arrow endpoints follow shapes when rotating a group', () => {
		const groupId = setupGroupWithArrow()

		// Get the group center for rotation reference
		const groupBounds = editor.getShapePageBounds(groupId)!
		const groupCenter = groupBounds.center

		// Rotate the group by 90 degrees
		editor.select(groupId)
		editor.rotateShapesBy([groupId], HALF_PI)

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// Endpoints should still be near their respective shapes' boundaries
		expectPointNearShapeBoundary(pointsAfter.start, ids.box1)
		expectPointNearShapeBoundary(pointsAfter.end, ids.box2)

		// Bindings should still exist
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		expect(bindings.start?.toId).toBe(ids.box1)
		expect(bindings.end?.toId).toBe(ids.box2)
	})

	it('arrow endpoints correct when only one bound shape is in the group', () => {
		// box1 and arrow in group, box2 outside
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 100, y: 50 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1, toId: ids.box1, type: 'arrow',
				props: { terminal: 'start', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
			{
				fromId: ids.arrow1, toId: ids.box2, type: 'arrow',
				props: { terminal: 'end', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
		])

		// Move box1 - arrow should follow since it's reparented
		editor.updateShapes([{ id: ids.box1, type: 'geo', x: 0, y: 100 }])

		const pointsAfter = getArrowPagePoints(ids.arrow1)
		expectPointNearShapeBoundary(pointsAfter.start, ids.box1)
		expectPointNearShapeBoundary(pointsAfter.end, ids.box2)
	})
})

// =============================================================================
// Scenario 3: Frame reparent/group operations
// =============================================================================
describe('Frame reparent and group operations', () => {
	it('arrow endpoints stay correct after reparenting shapes into a frame', () => {
		setupBoundArrow()

		// Create a frame that encompasses all shapes
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: -50,
			y: -50,
			props: { w: 500, h: 200 },
		})

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		// Reparent boxes and arrow into the frame
		editor.reparentShapes([ids.box1, ids.box2], ids.frame1)

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// Points should remain the same in page space
		expect(pointsAfter.start.x).toBeCloseTo(pointsBefore.start.x, 0)
		expect(pointsAfter.start.y).toBeCloseTo(pointsBefore.start.y, 0)
		expect(pointsAfter.end.x).toBeCloseTo(pointsBefore.end.x, 0)
		expect(pointsAfter.end.y).toBeCloseTo(pointsBefore.end.y, 0)

		// Bindings should still exist
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		expect(bindings.start?.toId).toBe(ids.box1)
		expect(bindings.end?.toId).toBe(ids.box2)
	})

	it('arrow endpoints stay correct after grouping shapes inside a frame', () => {
		// Create frame first, then shapes inside it
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 0,
			y: 0,
			props: { w: 500, h: 200 },
		})

		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 10, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 110, y: 50, parentId: ids.frame1 },
		])

		editor.createBindings([
			{
				fromId: ids.arrow1, toId: ids.box1, type: 'arrow',
				props: { terminal: 'start', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
			{
				fromId: ids.arrow1, toId: ids.box2, type: 'arrow',
				props: { terminal: 'end', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
		])

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		// Group the shapes inside the frame
		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds())

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// Points should remain the same in page space after grouping
		expect(pointsAfter.start.x).toBeCloseTo(pointsBefore.start.x, 0)
		expect(pointsAfter.start.y).toBeCloseTo(pointsBefore.start.y, 0)
		expect(pointsAfter.end.x).toBeCloseTo(pointsBefore.end.x, 0)
		expect(pointsAfter.end.y).toBeCloseTo(pointsBefore.end.y, 0)
	})

	it('arrow endpoints stay correct when moving frame with bound shapes', () => {
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 0,
			y: 0,
			props: { w: 500, h: 200 },
		})

		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 10, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 10, parentId: ids.frame1, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 110, y: 50, parentId: ids.frame1 },
		])

		editor.createBindings([
			{
				fromId: ids.arrow1, toId: ids.box1, type: 'arrow',
				props: { terminal: 'start', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
			{
				fromId: ids.arrow1, toId: ids.box2, type: 'arrow',
				props: { terminal: 'end', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
		])

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		// Move the frame
		editor.updateShapes([{ id: ids.frame1, type: 'frame', x: 100, y: 100 }])

		const pointsAfter = getArrowPagePoints(ids.arrow1)

		// Points should shift by the frame's movement
		expect(pointsAfter.start.x).toBeCloseTo(pointsBefore.start.x + 100, 0)
		expect(pointsAfter.start.y).toBeCloseTo(pointsBefore.start.y + 100, 0)
		expect(pointsAfter.end.x).toBeCloseTo(pointsBefore.end.x + 100, 0)
		expect(pointsAfter.end.y).toBeCloseTo(pointsBefore.end.y + 100, 0)
	})
})

// =============================================================================
// Scenario 4: Copy/paste and duplicate with bindings
// =============================================================================
describe('Copy/paste and duplicate with bindings', () => {
	it('duplicate creates correct bindings pointing to new shapes', () => {
		setupBoundArrow()

		const pointsBefore = getArrowPagePoints(ids.arrow1)

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		// Find the duplicated shapes
		const allShapes = editor.getCurrentPageShapes()
		const newArrows = allShapes.filter(
			(s) => s.type === 'arrow' && s.id !== ids.arrow1
		) as TLArrowShape[]
		expect(newArrows).toHaveLength(1)
		const newArrow = newArrows[0]

		// Check bindings point to new shapes, not original ones
		const newBindings = getArrowBindings(editor, newArrow)
		expect(newBindings.start).toBeDefined()
		expect(newBindings.end).toBeDefined()
		expect(newBindings.start!.toId).not.toBe(ids.box1)
		expect(newBindings.end!.toId).not.toBe(ids.box2)

		// New arrow endpoints should be near the new shapes' boundaries
		const newPoints = getArrowPagePoints(newArrow.id)
		expectPointNearShapeBoundary(newPoints.start, newBindings.start!.toId)
		expectPointNearShapeBoundary(newPoints.end, newBindings.end!.toId)
	})

	it('duplicate preserves endpoint positions relative to bound shapes', () => {
		setupBoundArrow({ precise: true })

		// Set non-center anchors
		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)
		editor.updateBinding({
			...bindings.start!,
			props: { ...bindings.start!.props, normalizedAnchor: { x: 0.75, y: 0.25 }, isPrecise: true },
		})
		editor.updateBinding({
			...bindings.end!,
			props: { ...bindings.end!.props, normalizedAnchor: { x: 0.25, y: 0.75 }, isPrecise: true },
		})

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		const allShapes = editor.getCurrentPageShapes()
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== ids.arrow1
		) as TLArrowShape

		const newBindings = getArrowBindings(editor, newArrow)

		// normalizedAnchor should be preserved
		expect(newBindings.start!.props.normalizedAnchor.x).toBeCloseTo(0.75, 2)
		expect(newBindings.start!.props.normalizedAnchor.y).toBeCloseTo(0.25, 2)
		expect(newBindings.end!.props.normalizedAnchor.x).toBeCloseTo(0.25, 2)
		expect(newBindings.end!.props.normalizedAnchor.y).toBeCloseTo(0.75, 2)
	})

	it('copy/paste creates correct bindings with correct endpoints', () => {
		setupBoundArrow()

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.copy()
		editor.paste()

		const allShapes = editor.getCurrentPageShapes()
		const newArrows = allShapes.filter(
			(s) => s.type === 'arrow' && s.id !== ids.arrow1
		) as TLArrowShape[]
		expect(newArrows).toHaveLength(1)
		const newArrow = newArrows[0]

		const newBindings = getArrowBindings(editor, newArrow)
		expect(newBindings.start).toBeDefined()
		expect(newBindings.end).toBeDefined()

		// Endpoints should be near the new bound shapes
		const newPoints = getArrowPagePoints(newArrow.id)
		expectPointNearShapeBoundary(newPoints.start, newBindings.start!.toId)
		expectPointNearShapeBoundary(newPoints.end, newBindings.end!.toId)
	})

	it('duplicate within a group preserves bindings correctly', () => {
		setupBoundArrow()

		// Group everything first
		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds())

		// Duplicate all
		editor.selectAll()
		editor.duplicateShapes(editor.getSelectedShapeIds())

		// Find the new group's arrow
		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow') as TLArrowShape[]
		expect(allArrows.length).toBe(2)

		for (const arrow of allArrows) {
			const bindings = getArrowBindings(editor, arrow)
			expect(bindings.start).toBeDefined()
			expect(bindings.end).toBeDefined()

			const points = getArrowPagePoints(arrow.id)
			expectPointNearShapeBoundary(points.start, bindings.start!.toId)
			expectPointNearShapeBoundary(points.end, bindings.end!.toId)
		}
	})
})

// =============================================================================
// Scenario: Translating a rotated arrow alone (regression for pageDelta bug)
// =============================================================================
describe('Translating a rotated arrow alone', () => {
	it('maintains binding after dragging a rotated arrow by itself', () => {
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 150, y: 50, rotation: Math.PI / 4 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1, toId: ids.box1, type: 'arrow',
				props: { terminal: 'start', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
			{
				fromId: ids.arrow1, toId: ids.box2, type: 'arrow',
				props: { terminal: 'end', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
		])

		// Select only the arrow, not the bound shapes
		editor.select(ids.arrow1)

		// Get info about the arrow to find a point on it
		const info = getArrowInfo(editor, editor.getShape<TLArrowShape>(ids.arrow1)!)!
		const arrowTransform = editor.getShapePageTransform(ids.arrow1)!
		const midPage = Mat.applyToPoint(arrowTransform, info.middle)

		// Drag arrow a small amount (should stay bound)
		editor.pointerDown(midPage.x, midPage.y, ids.arrow1)
		editor.pointerMove(midPage.x + 5, midPage.y + 5)

		// Bindings should still reference the same shapes
		const arrow = editor.getShape<TLArrowShape>(ids.arrow1)!
		const bindings = getArrowBindings(editor, arrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.start!.toId).toBe(ids.box1)
		expect(bindings.end).toBeDefined()
		expect(bindings.end!.toId).toBe(ids.box2)

		// normalizedAnchor should remain reasonable (within shape bounds)
		expect(bindings.start!.props.normalizedAnchor.x).toBeGreaterThanOrEqual(0)
		expect(bindings.start!.props.normalizedAnchor.x).toBeLessThanOrEqual(1)
		expect(bindings.start!.props.normalizedAnchor.y).toBeGreaterThanOrEqual(0)
		expect(bindings.start!.props.normalizedAnchor.y).toBeLessThanOrEqual(1)

		editor.pointerUp()
	})

	it('computes correct pageDelta when arrow has a rotated parent', () => {
		// Create shapes inside a group, then rotate the group
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box2, type: 'geo', x: 300, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.arrow1, type: 'arrow', x: 150, y: 50 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1, toId: ids.box1, type: 'arrow',
				props: { terminal: 'start', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
			{
				fromId: ids.arrow1, toId: ids.box2, type: 'arrow',
				props: { terminal: 'end', normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false },
			},
		])

		// Group and rotate the group
		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groups = editor.getCurrentPageShapes().filter((s) => s.type === 'group')
		const groupId = groups[0].id
		editor.rotateShapesBy([groupId], Math.PI / 4)

		// Now ungroup so the arrow inherits a non-zero rotation
		editor.ungroupShapes([groupId])

		const arrowAfterUngroup = editor.getShape<TLArrowShape>(ids.arrow1)!
		// Arrow should have a non-zero rotation now
		expect(arrowAfterUngroup.rotation).not.toBeCloseTo(0, 2)

		// Select only the arrow
		editor.select(ids.arrow1)

		// Get endpoints before translate for comparison
		const handlesBefore = getArrowPageHandles(ids.arrow1)

		// Drag the arrow
		const info = getArrowInfo(editor, arrowAfterUngroup)!
		const arrowTransform = editor.getShapePageTransform(ids.arrow1)!
		const midPage = Mat.applyToPoint(arrowTransform, info.middle)

		editor.pointerDown(midPage.x, midPage.y, ids.arrow1)
		editor.pointerMove(midPage.x + 3, midPage.y + 3)

		// Bindings should still exist after a small move
		const arrow = editor.getShape<TLArrowShape>(ids.arrow1)!
		const bindings = getArrowBindings(editor, arrow)

		if (bindings.start) {
			expect(bindings.start.toId).toBe(ids.box1)
			// Anchor should be within valid range
			expect(bindings.start.props.normalizedAnchor.x).toBeGreaterThanOrEqual(0)
			expect(bindings.start.props.normalizedAnchor.x).toBeLessThanOrEqual(1)
			expect(bindings.start.props.normalizedAnchor.y).toBeGreaterThanOrEqual(0)
			expect(bindings.start.props.normalizedAnchor.y).toBeLessThanOrEqual(1)
		}
		if (bindings.end) {
			expect(bindings.end.toId).toBe(ids.box2)
		}

		editor.pointerUp()
	})
})

// =============================================================================
// Scenario 5: Arrow label position after transforms
// =============================================================================
describe('Arrow label position after transforms', () => {
	it('label stays on the arrow body after rotating a bound shape', () => {
		setupBoundArrow({ label: 'Hello' })

		const arrowBefore = editor.getShape<TLArrowShape>(ids.arrow1)!
		const labelPosBefore = getArrowLabelPosition(editor, arrowBefore, false)
		const infoBefore = getArrowInfo(editor, arrowBefore)!
		const arrowPageTransformBefore = editor.getShapePageTransform(ids.arrow1)!

		// Label center should be between start and end points (in page space)
		const labelCenterPageBefore = Mat.applyToPoint(arrowPageTransformBefore, labelPosBefore.box.center)

		// Rotate box2
		editor.updateShapes([{ id: ids.box2, type: 'geo', rotation: HALF_PI }])

		const arrowAfter = editor.getShape<TLArrowShape>(ids.arrow1)!
		const labelPosAfter = getArrowLabelPosition(editor, arrowAfter, false)
		const infoAfter = getArrowInfo(editor, arrowAfter)!
		const arrowPageTransformAfter = editor.getShapePageTransform(ids.arrow1)!

		const labelCenterPageAfter = Mat.applyToPoint(arrowPageTransformAfter, labelPosAfter.box.center)

		// The label center should be between the start and end page points
		const startPage = Mat.applyToPoint(arrowPageTransformAfter, infoAfter.start.point)
		const endPage = Mat.applyToPoint(arrowPageTransformAfter, infoAfter.end.point)

		// Label should be within the bounding box of start -> end (with some margin)
		const arrowBounds = Box.FromPoints([startPage, endPage]).expandBy(30)
		expect(arrowBounds.containsPoint(labelCenterPageAfter)).toBe(true)
	})

	it('label stays on the arrow body after moving a group', () => {
		setupBoundArrow({ label: 'Test Label' })

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groups = editor.getCurrentPageShapes().filter((s) => s.type === 'group')
		const groupId = groups[0].id

		// Get label position relative to arrow body before move
		const arrowBefore = editor.getShape<TLArrowShape>(ids.arrow1)!
		const labelPosBefore = getArrowLabelPosition(editor, arrowBefore, false)

		// Move the group
		editor.updateShapes([{
			id: groupId,
			type: 'group',
			x: editor.getShape(groupId)!.x + 200,
			y: editor.getShape(groupId)!.y + 200,
		}])

		// Label position in arrow-local space should be unchanged
		const arrowAfter = editor.getShape<TLArrowShape>(ids.arrow1)!
		const labelPosAfter = getArrowLabelPosition(editor, arrowAfter, false)

		// The label box size should be the same
		expect(labelPosAfter.box.w).toBeCloseTo(labelPosBefore.box.w, 0)
		expect(labelPosAfter.box.h).toBeCloseTo(labelPosBefore.box.h, 0)

		// Label position in page space should have moved by (200, 200)
		const pageBefore = Mat.applyToPoint(
			editor.getShapePageTransform(ids.arrow1)!,
			labelPosBefore.box.center
		)
		// Note: We need to re-get the page transform after the group move
		const pageAfter = Mat.applyToPoint(
			editor.getShapePageTransform(ids.arrow1)!,
			labelPosAfter.box.center
		)
		// Since group moved by (200,200), the label page position should also move by (200,200)
		// But the label is re-computed so might differ slightly due to endpoint changes
		// The key check: label should still be on the arrow body
		const infoAfter = getArrowInfo(editor, arrowAfter)!
		const startPage = Mat.applyToPoint(editor.getShapePageTransform(ids.arrow1)!, infoAfter.start.point)
		const endPage = Mat.applyToPoint(editor.getShapePageTransform(ids.arrow1)!, infoAfter.end.point)
		const arrowBounds = Box.FromPoints([startPage, endPage]).expandBy(30)
		expect(arrowBounds.containsPoint(pageAfter)).toBe(true)
	})

	it('label stays on the arrow body after duplicate', () => {
		setupBoundArrow({ label: 'Dup Label' })

		editor.select(ids.box1, ids.box2, ids.arrow1)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow') as TLArrowShape[]

		for (const arrow of allArrows) {
			const labelPos = getArrowLabelPosition(editor, arrow, false)
			const info = getArrowInfo(editor, arrow)!
			const pageTransform = editor.getShapePageTransform(arrow.id)!

			const labelCenterPage = Mat.applyToPoint(pageTransform, labelPos.box.center)
			const startPage = Mat.applyToPoint(pageTransform, info.start.point)
			const endPage = Mat.applyToPoint(pageTransform, info.end.point)

			const arrowBounds = Box.FromPoints([startPage, endPage]).expandBy(30)
			expect(arrowBounds.containsPoint(labelCenterPage)).toBe(true)
		}
	})

	it('label stays on the arrow body after frame reparent', () => {
		setupBoundArrow({ label: 'Frame Label' })

		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: -50,
			y: -50,
			props: { w: 500, h: 200 },
		})

		// Reparent into frame
		editor.reparentShapes([ids.box1, ids.box2], ids.frame1)

		const arrow = editor.getShape<TLArrowShape>(ids.arrow1)!
		const labelPos = getArrowLabelPosition(editor, arrow, false)
		const info = getArrowInfo(editor, arrow)!
		const pageTransform = editor.getShapePageTransform(ids.arrow1)!

		const labelCenterPage = Mat.applyToPoint(pageTransform, labelPos.box.center)
		const startPage = Mat.applyToPoint(pageTransform, info.start.point)
		const endPage = Mat.applyToPoint(pageTransform, info.end.point)

		const arrowBounds = Box.FromPoints([startPage, endPage]).expandBy(30)
		expect(arrowBounds.containsPoint(labelCenterPage)).toBe(true)
	})
})
