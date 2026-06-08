import {
	createShapeId,
	Mat,
	PI,
	PI2,
	TLArrowShape,
	TLShapeId,
	Vec,
	toRichText,
} from '@tldraw/editor'
import { getArrowInfo } from '../lib/shapes/arrow/getArrowInfo'
import { getArrowLabelPosition } from '../lib/shapes/arrow/arrowLabel'
import { createOrUpdateArrowBinding, getArrowBindings } from '../lib/shapes/arrow/shared'
import { TestEditor } from './TestEditor'

let editor: TestEditor

const ids = {
	frame1: createShapeId('frame1'),
	group1: createShapeId('group1'),
	box1: createShapeId('box1'),
	box2: createShapeId('box2'),
	box3: createShapeId('box3'),
	arrow1: createShapeId('arrow1'),
}

beforeEach(() => {
	editor = new TestEditor()
	editor.selectAll().deleteShapes(editor.getSelectedShapeIds())
})

/**
 * Get the page-space point of the binding anchor (the normalized anchor
 * converted to a page-space point on the bound shape).
 */
function getBindingAnchorPagePoint(arrowId: TLShapeId, terminal: 'start' | 'end'): Vec | null {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const binding = info.bindings[terminal]
	if (!binding) return null

	const boundShape = editor.getShape(binding.toId)!
	const { point, size } = editor.getShapeGeometry(boundShape).bounds
	const anchor = binding.props.isPrecise
		? binding.props.normalizedAnchor
		: { x: 0.5, y: 0.5 }
	const shapePoint = Vec.Add(point, Vec.MulV(anchor, size))
	return editor.getShapePageTransform(boundShape)!.applyToPoint(shapePoint)
}

/**
 * Get the page-space handle point from arrow info (the terminal handle,
 * which should equal the binding anchor in page space).
 */
function getArrowHandlePagePoint(arrowId: TLShapeId, terminal: 'start' | 'end'): Vec {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const local = terminal === 'start' ? info.start.handle : info.end.handle
	const pageTransform = editor.getShapePageTransform(arrowId)!
	return pageTransform.applyToPoint(local)
}

/**
 * Get the page-space visual endpoint from arrow info (after intersection/offset).
 */
function getArrowPointPagePoint(arrowId: TLShapeId, terminal: 'start' | 'end'): Vec {
	const arrow = editor.getShape<TLArrowShape>(arrowId)!
	const info = getArrowInfo(editor, arrow)!
	const local = terminal === 'start' ? info.start.point : info.end.point
	const pageTransform = editor.getShapePageTransform(arrowId)!
	return pageTransform.applyToPoint(local)
}

/**
 * Get the page-space center of a shape.
 */
function getShapePageCenter(shapeId: TLShapeId): Vec {
	return editor.getShapePageBounds(shapeId)!.center
}

/**
 * Create a standard two-box-with-arrow setup.
 */
function setupBoundArrow(
	opts: {
		box1Parent?: TLShapeId
		box2Parent?: TLShapeId
		arrowParent?: TLShapeId
		box1Pos?: { x: number; y: number }
		box2Pos?: { x: number; y: number }
		boxSize?: { w: number; h: number }
		anchor?: { x: number; y: number }
		withLabel?: boolean
	} = {}
) {
	const box1Pos = opts.box1Pos ?? { x: 100, y: 100 }
	const box2Pos = opts.box2Pos ?? { x: 400, y: 100 }
	const boxSize = opts.boxSize ?? { w: 100, h: 100 }
	const anchor = opts.anchor ?? { x: 0.5, y: 0.5 }

	editor.createShapes([
		{
			id: ids.box1,
			type: 'geo',
			x: box1Pos.x,
			y: box1Pos.y,
			parentId: opts.box1Parent,
			props: boxSize,
		},
		{
			id: ids.box2,
			type: 'geo',
			x: box2Pos.x,
			y: box2Pos.y,
			parentId: opts.box2Parent,
			props: boxSize,
		},
		{
			id: ids.arrow1,
			type: 'arrow',
			x: box1Pos.x + boxSize.w,
			y: box1Pos.y + boxSize.h / 2,
			parentId: opts.arrowParent,
			props: {
				start: { x: 0, y: 0 },
				end: { x: box2Pos.x - box1Pos.x - boxSize.w, y: 0 },
				...(opts.withLabel ? { richText: toRichText('Hello') } : {}),
			},
		},
	])

	createOrUpdateArrowBinding(editor, ids.arrow1, ids.box1, {
		terminal: 'start',
		normalizedAnchor: anchor,
		isExact: false,
		isPrecise: true,
		snap: 'none',
	})

	createOrUpdateArrowBinding(editor, ids.arrow1, ids.box2, {
		terminal: 'end',
		normalizedAnchor: anchor,
		isExact: false,
		isPrecise: true,
		snap: 'none',
	})

	return { box1: ids.box1, box2: ids.box2, arrow: ids.arrow1 }
}

/**
 * Assert that two points are within tolerance of each other.
 */
function expectPointsClose(actual: Vec, expected: Vec, tolerance = 2) {
	const dist = Vec.Dist(actual, expected)
	expect(dist).toBeLessThan(tolerance)
}

// ============================================================================
// Test 1: Rotating a bound shape
// ============================================================================
describe('rotating a bound shape', () => {
	it('arrow handle follows the binding anchor when bound shape rotates', () => {
		const { arrow, box1 } = setupBoundArrow({ anchor: { x: 0.5, y: 0.5 } })

		// The handle page point should match the binding anchor page point
		const handleBefore = getArrowHandlePagePoint(arrow, 'start')
		const anchorBefore = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(handleBefore, anchorBefore, 1)

		// Rotate box1 by 45 degrees
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 4 })

		// Handle should follow the anchor to its new position after rotation
		// (shape rotates around its origin, so center anchor moves in page space)
		const handleAfter = getArrowHandlePagePoint(arrow, 'start')
		const anchorAfter = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(handleAfter, anchorAfter, 1)
	})

	it('arrow handle follows non-center anchor when shape rotates', () => {
		const { arrow, box1 } = setupBoundArrow({ anchor: { x: 0.9, y: 0.5 } })

		// Record the anchor page position before rotation
		const anchorBefore = getBindingAnchorPagePoint(arrow, 'start')!
		const handleBefore = getArrowHandlePagePoint(arrow, 'start')
		expectPointsClose(handleBefore, anchorBefore, 1)

		// Rotate box1 by 90 degrees
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 2 })

		// The handle should follow the anchor to its new position
		const anchorAfter = getBindingAnchorPagePoint(arrow, 'start')!
		const handleAfter = getArrowHandlePagePoint(arrow, 'start')
		expectPointsClose(handleAfter, anchorAfter, 1)
	})

	it('rotating bound shape 360 degrees returns handle to original position', () => {
		const { arrow, box1 } = setupBoundArrow({ anchor: { x: 0.8, y: 0.3 } })

		const handleBefore = getArrowHandlePagePoint(arrow, 'start')

		// Rotate box1 by 360 degrees
		editor.updateShape({ id: box1, type: 'geo', rotation: PI2 })

		const handleAfter = getArrowHandlePagePoint(arrow, 'start')
		expectPointsClose(handleBefore, handleAfter, 1)
	})

	it('bindings are preserved after rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 3 })

		const bindings = getArrowBindings(editor, editor.getShape<TLArrowShape>(arrow)!)
		expect(bindings.start?.toId).toBe(box1)
		expect(bindings.end?.toId).toBe(box2)
		expect(bindings.start?.props.normalizedAnchor).toMatchObject({ x: 0.5, y: 0.5 })
	})
})

// ============================================================================
// Test 2: Moving/rotating a group containing bound arrows
// ============================================================================
describe('moving/rotating a group with bound arrows', () => {
	it('handles follow shapes after group translation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Record handle positions
		const startHandleBefore = getArrowHandlePagePoint(arrow, 'start')
		const endHandleBefore = getArrowHandlePagePoint(arrow, 'end')

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())

		// After grouping, handles should be at same page positions
		const startHandleAfterGroup = getArrowHandlePagePoint(arrow, 'start')
		const endHandleAfterGroup = getArrowHandlePagePoint(arrow, 'end')
		expectPointsClose(startHandleBefore, startHandleAfterGroup, 2)
		expectPointsClose(endHandleBefore, endHandleAfterGroup, 2)

		// Find the group and move it
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!
		editor.updateShape({
			id: groupShape.id,
			type: 'group',
			x: groupShape.x + 100,
			y: groupShape.y + 50,
		})

		// After translation, handles should have moved by (100, 50)
		const startHandleAfterMove = getArrowHandlePagePoint(arrow, 'start')
		const endHandleAfterMove = getArrowHandlePagePoint(arrow, 'end')
		expectPointsClose(startHandleAfterMove, Vec.Add(startHandleAfterGroup, new Vec(100, 50)), 2)
		expectPointsClose(endHandleAfterMove, Vec.Add(endHandleAfterGroup, new Vec(100, 50)), 2)
	})

	it('handles follow shapes after group rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		// Rotate the group
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 4 })

		// After rotation, handles should still match their binding anchors
		const startHandle = getArrowHandlePagePoint(arrow, 'start')
		const startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(arrow, 'end')
		const endAnchor = getBindingAnchorPagePoint(arrow, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})
})

// ============================================================================
// Test 3: Frame reparenting with bound arrows
// ============================================================================
describe('frame reparenting with bound arrows', () => {
	it('handles do not drift when shapes are reparented into a frame', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		const startBefore = getArrowHandlePagePoint(arrow, 'start')
		const endBefore = getArrowHandlePagePoint(arrow, 'end')

		// Create a frame that encompasses all shapes
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 50,
			y: 50,
			props: { w: 500, h: 200 },
		})

		// Reparent shapes into the frame
		editor.reparentShapes([box1, box2, arrow], ids.frame1)

		const startAfter = getArrowHandlePagePoint(arrow, 'start')
		const endAfter = getArrowHandlePagePoint(arrow, 'end')

		expectPointsClose(startBefore, startAfter, 2)
		expectPointsClose(endBefore, endAfter, 2)
	})

	it('handles move with frame translation', () => {
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 0,
			y: 0,
			props: { w: 600, h: 300 },
		})

		const { arrow } = setupBoundArrow({
			box1Parent: ids.frame1,
			box2Parent: ids.frame1,
			arrowParent: ids.frame1,
		})

		const startBefore = getArrowHandlePagePoint(arrow, 'start')
		const endBefore = getArrowHandlePagePoint(arrow, 'end')

		// Move the frame
		editor.updateShape({ id: ids.frame1, type: 'frame', x: 100, y: 100 })

		const startAfter = getArrowHandlePagePoint(arrow, 'start')
		const endAfter = getArrowHandlePagePoint(arrow, 'end')

		expectPointsClose(startAfter, Vec.Add(startBefore, new Vec(100, 100)), 2)
		expectPointsClose(endAfter, Vec.Add(endBefore, new Vec(100, 100)), 2)
	})

	it('handles follow bound shapes after frame rotation', () => {
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 0,
			y: 0,
			props: { w: 600, h: 300 },
		})

		const { arrow } = setupBoundArrow({
			box1Parent: ids.frame1,
			box2Parent: ids.frame1,
			arrowParent: ids.frame1,
		})

		// Rotate the frame
		editor.updateShape({ id: ids.frame1, type: 'frame', rotation: PI / 6 })

		// Handles should still match their binding anchors
		const startHandle = getArrowHandlePagePoint(arrow, 'start')
		const startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(arrow, 'end')
		const endAnchor = getBindingAnchorPagePoint(arrow, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})
})

// ============================================================================
// Test 4: Copy/paste and duplicate with arrow bindings
// ============================================================================
describe('copy/paste and duplicate with arrow bindings', () => {
	it('duplicated arrows have bindings pointing to duplicated shapes', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Duplicate all shapes
		editor.select(box1, box2, arrow)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		// Find the new arrow
		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		expect(allArrows.length).toBe(2)
		const newArrow = allArrows.find((s) => s.id !== arrow)! as TLArrowShape

		// Check bindings
		const newBindings = getArrowBindings(editor, newArrow)
		expect(newBindings.start).toBeDefined()
		expect(newBindings.end).toBeDefined()
		expect(newBindings.start!.toId).not.toBe(box1)
		expect(newBindings.end!.toId).not.toBe(box2)

		// The new arrow's handles should match their binding anchors
		const startHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const startAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(newArrow.id, 'end')
		const endAnchor = getBindingAnchorPagePoint(newArrow.id, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})

	it('copy/paste preserves normalized anchor', () => {
		const { arrow, box1, box2 } = setupBoundArrow({ anchor: { x: 0.8, y: 0.3 } })

		// Copy and paste
		editor.select(box1, box2, arrow)
		editor.copy()
		editor.paste()

		// Find the new arrow
		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.id !== arrow)! as TLArrowShape

		// Check bindings preserve normalizedAnchor
		const newBindings = getArrowBindings(editor, newArrow)
		expect(newBindings.start).toBeDefined()
		expect(newBindings.end).toBeDefined()

		const origBindings = getArrowBindings(editor, editor.getShape(arrow) as TLArrowShape)
		expect(newBindings.start!.props.normalizedAnchor.x).toBeCloseTo(
			origBindings.start!.props.normalizedAnchor.x,
			3
		)
		expect(newBindings.start!.props.normalizedAnchor.y).toBeCloseTo(
			origBindings.start!.props.normalizedAnchor.y,
			3
		)

		// Handle should match anchor
		const startHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const startAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)
	})

	it('duplicate preserves endpoint position relative to bound shape', () => {
		const { arrow, box1, box2 } = setupBoundArrow({ anchor: { x: 0.8, y: 0.3 } })

		// Get the relative position of the start handle to box1
		const handlePage = getArrowHandlePagePoint(arrow, 'start')
		const box1Bounds = editor.getShapePageBounds(box1)!
		const relX = (handlePage.x - box1Bounds.x) / box1Bounds.w
		const relY = (handlePage.y - box1Bounds.y) / box1Bounds.h

		// Duplicate
		editor.select(box1, box2, arrow)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		// Find new arrow
		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.id !== arrow)! as TLArrowShape
		const newBindings = getArrowBindings(editor, newArrow)
		const newBox1 = editor.getShape(newBindings.start!.toId)!
		const newBox1Bounds = editor.getShapePageBounds(newBox1.id)!

		// Check relative position is preserved
		const newHandlePage = getArrowHandlePagePoint(newArrow.id, 'start')
		const newRelX = (newHandlePage.x - newBox1Bounds.x) / newBox1Bounds.w
		const newRelY = (newHandlePage.y - newBox1Bounds.y) / newBox1Bounds.h

		expect(newRelX).toBeCloseTo(relX, 1)
		expect(newRelY).toBeCloseTo(relY, 1)
	})
})

// ============================================================================
// Test 5: Label position after transforms
// ============================================================================
describe('arrow label position after transforms', () => {
	it('label is valid and on arrow body after bound shape rotation', () => {
		const { arrow, box1 } = setupBoundArrow({ withLabel: true })

		// Rotate box1
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 3 })

		const arrowShape = editor.getShape<TLArrowShape>(arrow)!
		const info = getArrowInfo(editor, arrowShape)!
		const labelPos = getArrowLabelPosition(editor, arrowShape, false)

		expect(info.isValid).toBe(true)
		expect(labelPos.box.isValid()).toBe(true)
		expect(labelPos.box.w).toBeGreaterThan(0)
		expect(labelPos.box.h).toBeGreaterThan(0)

		// Label center in page space should be between start and end
		const pageTransform = editor.getShapePageTransform(arrow)!
		const startPage = pageTransform.applyToPoint(info.start.point)
		const endPage = pageTransform.applyToPoint(info.end.point)
		const labelPage = pageTransform.applyToPoint(labelPos.box.center)

		const midPage = Vec.Med(startPage, endPage)
		const maxDist = Vec.Dist(startPage, endPage) / 2 + 50
		expect(Vec.Dist(labelPage, midPage)).toBeLessThan(maxDist)
	})

	it('label stays on arrow body after group rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow({ withLabel: true })

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		// Rotate the group
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 4 })

		const arrowShape = editor.getShape<TLArrowShape>(arrow)!
		const info = getArrowInfo(editor, arrowShape)!
		const labelPos = getArrowLabelPosition(editor, arrowShape, false)

		expect(info.isValid).toBe(true)
		expect(labelPos.box.isValid()).toBe(true)

		// Label center should be between start and end in page space
		const pageTransform = editor.getShapePageTransform(arrow)!
		const startPage = pageTransform.applyToPoint(info.start.point)
		const endPage = pageTransform.applyToPoint(info.end.point)
		const labelPage = pageTransform.applyToPoint(labelPos.box.center)
		const midPage = Vec.Med(startPage, endPage)
		const maxDist = Vec.Dist(startPage, endPage) / 2 + 50
		expect(Vec.Dist(labelPage, midPage)).toBeLessThan(maxDist)
	})

	it('label position is correct after copy/paste', () => {
		const { arrow, box1, box2 } = setupBoundArrow({ withLabel: true })

		editor.select(box1, box2, arrow)
		editor.copy()
		editor.paste()

		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.id !== arrow)! as TLArrowShape

		const info = getArrowInfo(editor, newArrow)!
		const labelPos = getArrowLabelPosition(editor, newArrow, false)

		expect(info.isValid).toBe(true)
		expect(labelPos.box.isValid()).toBe(true)

		const pageTransform = editor.getShapePageTransform(newArrow.id)!
		const startPage = pageTransform.applyToPoint(info.start.point)
		const endPage = pageTransform.applyToPoint(info.end.point)
		const labelPage = pageTransform.applyToPoint(labelPos.box.center)
		const midPage = Vec.Med(startPage, endPage)
		const maxDist = Vec.Dist(startPage, endPage) / 2 + 50
		expect(Vec.Dist(labelPage, midPage)).toBeLessThan(maxDist)
	})
})

// ============================================================================
// Test 6: Endpoint stability under various transform chains
// ============================================================================
describe('endpoint stability under transform chains', () => {
	it('handles stable after nested group rotation and shape rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		// Rotate the group
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 6 })

		// Rotate box1 within the group
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 3 })

		// Handles should still match their binding anchors
		const startHandle = getArrowHandlePagePoint(arrow, 'start')
		const startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(arrow, 'end')
		const endAnchor = getBindingAnchorPagePoint(arrow, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})

	it('duplicate a rotated group produces correct endpoints', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		// Rotate the group
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 4 })

		// Duplicate the group
		editor.select(groupShape.id)
		editor.duplicateShapes(editor.getSelectedShapeIds(), { x: 50, y: 50 })

		// Find the new group and new arrow
		const allGroups = editor.getCurrentPageShapes().filter((s) => s.type === 'group')
		expect(allGroups.length).toBe(2)
		const newGroup = allGroups.find((s) => s.id !== groupShape.id)!

		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.parentId === newGroup.id)! as TLArrowShape

		// Check bindings
		const newBindings = getArrowBindings(editor, newArrow)
		expect(newBindings.start).toBeDefined()
		expect(newBindings.end).toBeDefined()

		// Handles should match anchors
		const startHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const startAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(newArrow.id, 'end')
		const endAnchor = getBindingAnchorPagePoint(newArrow.id, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})

	it('reparent arrow out of group and back preserves handles', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Group all shapes
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())

		const startInGroup = getArrowHandlePagePoint(arrow, 'start')
		const endInGroup = getArrowHandlePagePoint(arrow, 'end')

		// Ungroup
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!
		editor.ungroupShapes([groupShape.id])

		const startAfterUngroup = getArrowHandlePagePoint(arrow, 'start')
		const endAfterUngroup = getArrowHandlePagePoint(arrow, 'end')

		expectPointsClose(startInGroup, startAfterUngroup, 2)
		expectPointsClose(endInGroup, endAfterUngroup, 2)
	})

	it('arrow binding is stable after reparenting arrow into frame with bound shapes', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Create a frame
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 50,
			y: 50,
			props: { w: 500, h: 200 },
		})

		// Record handles before reparent
		const startBefore = getArrowHandlePagePoint(arrow, 'start')
		const endBefore = getArrowHandlePagePoint(arrow, 'end')

		// Reparent just the arrow into the frame (shapes stay on page)
		editor.reparentShapes([arrow], ids.frame1)

		const startAfter = getArrowHandlePagePoint(arrow, 'start')
		const endAfter = getArrowHandlePagePoint(arrow, 'end')

		// Handles should still match anchors even after reparenting
		const startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		const endAnchor = getBindingAnchorPagePoint(arrow, 'end')!
		expectPointsClose(startAfter, startAnchor, 2)
		expectPointsClose(endAfter, endAnchor, 2)
	})
})

// ============================================================================
// Test 7: Arc (bent) arrow stability
// ============================================================================
describe('arc arrow stability after transforms', () => {
	it('arc arrow handle follows anchor after bound shape rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Add bend to make it an arc arrow
		editor.updateShape({
			id: arrow,
			type: 'arrow',
			props: { bend: 50, kind: 'arc' },
		})

		const handleBefore = getArrowHandlePagePoint(arrow, 'start')
		const anchorBefore = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(handleBefore, anchorBefore, 1)

		// Rotate box1
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 4 })

		const handleAfter = getArrowHandlePagePoint(arrow, 'start')
		const anchorAfter = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(handleAfter, anchorAfter, 1)
	})

	it('arc arrow handle follows anchor after group rotation', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Add bend
		editor.updateShape({
			id: arrow,
			type: 'arrow',
			props: { bend: 50, kind: 'arc' },
		})

		// Group and rotate
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 3 })

		const startHandle = getArrowHandlePagePoint(arrow, 'start')
		const startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(arrow, 'end')
		const endAnchor = getBindingAnchorPagePoint(arrow, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})

	it('arc arrow label stays on body after transforms', () => {
		const { arrow, box1, box2 } = setupBoundArrow({ withLabel: true })

		// Add bend
		editor.updateShape({
			id: arrow,
			type: 'arrow',
			props: { bend: 50, kind: 'arc' },
		})

		// Group, rotate, then check label
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 6 })

		const arrowShape = editor.getShape<TLArrowShape>(arrow)!
		const info = getArrowInfo(editor, arrowShape)!
		const labelPos = getArrowLabelPosition(editor, arrowShape, false)

		expect(info.isValid).toBe(true)
		expect(labelPos.box.isValid()).toBe(true)
		expect(labelPos.box.w).toBeGreaterThan(0)
	})

	it('arc arrow duplicate preserves handle-anchor relationship', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Add bend
		editor.updateShape({
			id: arrow,
			type: 'arrow',
			props: { bend: 50, kind: 'arc' },
		})

		// Duplicate
		editor.select(box1, box2, arrow)
		editor.duplicateShapes(editor.getSelectedShapeIds())

		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.id !== arrow)! as TLArrowShape

		const startHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const startAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		const endHandle = getArrowHandlePagePoint(newArrow.id, 'end')
		const endAnchor = getBindingAnchorPagePoint(newArrow.id, 'end')!
		expectPointsClose(endHandle, endAnchor, 2)
	})
})

// ============================================================================
// Test 8: Arrow with mixed bound/free terminals
// ============================================================================
describe('arrow with one bound and one free terminal', () => {
	it('bound handle follows anchor after reparenting', () => {
		// Create arrow bound to only one shape
		editor.createShapes([
			{ id: ids.box1, type: 'geo', x: 100, y: 100, props: { w: 100, h: 100 } },
			{
				id: ids.arrow1,
				type: 'arrow',
				x: 200,
				y: 150,
				props: { start: { x: 0, y: 0 }, end: { x: 200, y: 0 } },
			},
		])

		createOrUpdateArrowBinding(editor, ids.arrow1, ids.box1, {
			terminal: 'start',
			normalizedAnchor: { x: 0.5, y: 0.5 },
			isExact: false,
			isPrecise: true,
			snap: 'none',
		})

		// Create a frame and reparent arrow into it
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 50,
			y: 50,
			props: { w: 500, h: 200 },
		})

		const handleBefore = getArrowHandlePagePoint(ids.arrow1, 'start')

		editor.reparentShapes([ids.arrow1], ids.frame1)

		const handleAfter = getArrowHandlePagePoint(ids.arrow1, 'start')
		const anchorAfter = getBindingAnchorPagePoint(ids.arrow1, 'start')!

		// Handle should still match anchor
		expectPointsClose(handleAfter, anchorAfter, 2)
	})
})

// ============================================================================
// Test 9: Sequential complex operations
// ============================================================================
describe('sequential complex operations', () => {
	it('endpoints stable after: create → group → rotate → move → duplicate', () => {
		const { arrow, box1, box2 } = setupBoundArrow()

		// Step 1: Group
		editor.select(box1, box2, arrow)
		editor.groupShapes(editor.getSelectedShapeIds())
		const groupShape = editor.getCurrentPageShapes().find((s) => s.type === 'group')!

		// Step 2: Rotate group
		editor.updateShape({ id: groupShape.id, type: 'group', rotation: PI / 6 })

		let startHandle = getArrowHandlePagePoint(arrow, 'start')
		let startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		// Step 3: Move group
		editor.updateShape({
			id: groupShape.id,
			type: 'group',
			x: groupShape.x + 100,
			y: groupShape.y + 50,
		})

		startHandle = getArrowHandlePagePoint(arrow, 'start')
		startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		// Step 4: Rotate box1 within group
		editor.updateShape({ id: box1, type: 'geo', rotation: PI / 4 })

		startHandle = getArrowHandlePagePoint(arrow, 'start')
		startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		// Step 5: Duplicate
		editor.select(groupShape.id)
		editor.duplicateShapes(editor.getSelectedShapeIds(), { x: 50, y: 50 })

		const allGroups = editor.getCurrentPageShapes().filter((s) => s.type === 'group')
		const newGroup = allGroups.find((s) => s.id !== groupShape.id)!
		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.parentId === newGroup.id)! as TLArrowShape

		const newStartHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const newStartAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(newStartHandle, newStartAnchor, 2)

		const newEndHandle = getArrowHandlePagePoint(newArrow.id, 'end')
		const newEndAnchor = getBindingAnchorPagePoint(newArrow.id, 'end')!
		expectPointsClose(newEndHandle, newEndAnchor, 2)
	})

	it('endpoints stable after: create → frame → rotate frame → copy → paste', () => {
		// Create frame with shapes inside
		editor.createShape({
			id: ids.frame1,
			type: 'frame',
			x: 0,
			y: 0,
			props: { w: 600, h: 300 },
		})

		const { arrow } = setupBoundArrow({
			box1Parent: ids.frame1,
			box2Parent: ids.frame1,
			arrowParent: ids.frame1,
		})

		// Rotate the frame
		editor.updateShape({ id: ids.frame1, type: 'frame', rotation: PI / 5 })

		// Verify before copy
		let startHandle = getArrowHandlePagePoint(arrow, 'start')
		let startAnchor = getBindingAnchorPagePoint(arrow, 'start')!
		expectPointsClose(startHandle, startAnchor, 2)

		// Copy and paste
		editor.select(ids.frame1)
		editor.copy()
		editor.paste()

		// Find the new frame and arrow
		const allFrames = editor.getCurrentPageShapes().filter((s) => s.type === 'frame')
		expect(allFrames.length).toBe(2)
		const newFrame = allFrames.find((s) => s.id !== ids.frame1)!

		const allArrows = editor.getCurrentPageShapes().filter((s) => s.type === 'arrow')
		const newArrow = allArrows.find((s) => s.parentId === newFrame.id)! as TLArrowShape

		// Verify after paste
		const newStartHandle = getArrowHandlePagePoint(newArrow.id, 'start')
		const newStartAnchor = getBindingAnchorPagePoint(newArrow.id, 'start')!
		expectPointsClose(newStartHandle, newStartAnchor, 2)

		const newEndHandle = getArrowHandlePagePoint(newArrow.id, 'end')
		const newEndAnchor = getBindingAnchorPagePoint(newArrow.id, 'end')!
		expectPointsClose(newEndHandle, newEndAnchor, 2)
	})
})
