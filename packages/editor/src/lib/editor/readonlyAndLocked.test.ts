import {
	Geometry2d,
	RecordProps,
	Rectangle2d,
	ShapeUtil,
	T,
	TLShape,
	TLShapeId,
	createShapeId,
	createTLStore,
} from '../..'
import { Editor } from './Editor'

const MY_CUSTOM_SHAPE_TYPE = 'my-custom-shape'

declare module '@tldraw/tlschema' {
	export interface TLGlobalShapePropsMap {
		[MY_CUSTOM_SHAPE_TYPE]: { w: number; h: number; text: string | undefined; isFilled: boolean }
	}
}

type ICustomShape = TLShape<typeof MY_CUSTOM_SHAPE_TYPE>

class CustomShape extends ShapeUtil<ICustomShape> {
	static override type = MY_CUSTOM_SHAPE_TYPE
	static override props: RecordProps<ICustomShape> = {
		w: T.number,
		h: T.number,
		text: T.optional(T.string), // 如果 T.optional 不对，请看下面的小提示
		isFilled: T.boolean,
	}
	getDefaultProps(): ICustomShape['props'] {
		return { w: 200, h: 200, text: undefined, isFilled: true }
	}
	getGeometry(shape: ICustomShape): Geometry2d {
		return new Rectangle2d({
			width: shape.props.w,
			height: shape.props.h,
			isFilled: false,
		})
	}
	getIndicatorPath() {
		return undefined
	}
	component() {}
}

let editor: Editor
let shapeA: TLShapeId
let shapeB: TLShapeId
let lockedShape: TLShapeId

beforeEach(() => {
	editor = new Editor({
		shapeUtils: [CustomShape],
		bindingUtils: [],
		tools: [],
		store: createTLStore({ shapeUtils: [CustomShape], bindingUtils: [] }),
		getContainer: () => document.body,
	})
	editor.setCamera = vi.fn()

	// Create two unlocked shapes and one locked shape
	shapeA = createShapeId('shapeA')
	shapeB = createShapeId('shapeB')
	lockedShape = createShapeId('lockedShape')

	editor.createShapes([
		{
			id: shapeA,
			type: MY_CUSTOM_SHAPE_TYPE,
			x: 0,
			y: 0,
			props: { w: 100, h: 100 },
		},
		{
			id: shapeB,
			type: MY_CUSTOM_SHAPE_TYPE,
			x: 200,
			y: 0,
			props: { w: 100, h: 100 },
		},
		{
			id: lockedShape,
			type: MY_CUSTOM_SHAPE_TYPE,
			x: 400,
			y: 0,
			props: { w: 100, h: 100 },
			isLocked: true,
		},
	])

	editor.selectNone()
})

describe('readonly + locked interaction', () => {
	describe('selectAll in readonly mode', () => {
		it('should include locked shapes when in readonly mode', () => {
			editor.updateInstanceState({ isReadonly: true })
			editor.selectAll()

			const selected = editor.getSelectedShapeIds()
			expect(selected).toContain(shapeA)
			expect(selected).toContain(shapeB)
			expect(selected).toContain(lockedShape)
		})

		it('should exclude locked shapes in normal mode', () => {
			editor.selectAll()

			const selected = editor.getSelectedShapeIds()
			expect(selected).toContain(shapeA)
			expect(selected).toContain(shapeB)
			expect(selected).not.toContain(lockedShape)
		})
	})

	describe('readonly guards on write operations', () => {
		beforeEach(() => {
			editor.updateInstanceState({ isReadonly: true })
		})

		it('should block deleteShapes in readonly mode', () => {
			editor.deleteShapes([shapeA])
			expect(editor.getShape(shapeA)).toBeDefined()
		})

		it('should block duplicateShapes in readonly mode', () => {
			const countBefore = editor.getCurrentPageShapes().length
			editor.duplicateShapes([shapeA])
			expect(editor.getCurrentPageShapes().length).toBe(countBefore)
		})

		it('should block rotateShapesBy in readonly mode', () => {
			const rotationBefore = editor.getShape(shapeA)!.rotation
			editor.rotateShapesBy([shapeA], Math.PI / 4)
			expect(editor.getShape(shapeA)!.rotation).toBe(rotationBefore)
		})

		it('should block nudgeShapes in readonly mode', () => {
			const xBefore = editor.getShape(shapeA)!.x
			const yBefore = editor.getShape(shapeA)!.y
			editor.nudgeShapes([shapeA], { x: 10, y: 10 })
			expect(editor.getShape(shapeA)!.x).toBe(xBefore)
			expect(editor.getShape(shapeA)!.y).toBe(yBefore)
		})

		it('should block updateShapes in readonly mode', () => {
			const xBefore = editor.getShape(shapeA)!.x
			editor.updateShapes([{ id: shapeA, type: MY_CUSTOM_SHAPE_TYPE, x: 999 }])
			expect(editor.getShape(shapeA)!.x).toBe(xBefore)
		})

		it('should block groupShapes in readonly mode', () => {
			const countBefore = editor.getCurrentPageShapes().length
			editor.groupShapes([shapeA, shapeB])
			expect(editor.getCurrentPageShapes().length).toBe(countBefore)
		})
	})

	describe('ignoreShapeLock preserves programmatic overrides', () => {
		it('should allow deleteShapes on locked shapes with ignoreShapeLock', () => {
			editor.run(
				() => {
					editor.deleteShapes([lockedShape])
				},
				{ ignoreShapeLock: true }
			)

			expect(editor.getShape(lockedShape)).toBeUndefined()
		})

		it('should allow duplicateShapes on locked shapes with ignoreShapeLock', () => {
			const countBefore = editor.getCurrentPageShapes().length

			editor.run(
				() => {
					editor.duplicateShapes([lockedShape])
				},
				{ ignoreShapeLock: true }
			)

			// Should have created at least one new shape
			expect(editor.getCurrentPageShapes().length).toBeGreaterThan(countBefore)
		})

		it('should allow updateShapes on locked shapes with ignoreShapeLock', () => {
			editor.run(
				() => {
					editor.updateShapes([{ id: lockedShape, type: MY_CUSTOM_SHAPE_TYPE, x: 999 }])
				},
				{ ignoreShapeLock: true }
			)

			expect(editor.getShape(lockedShape)!.x).toBe(999)
		})

		it('should still block updateShapes on locked shapes without ignoreShapeLock', () => {
			const xBefore = editor.getShape(lockedShape)!.x
			editor.updateShapes([{ id: lockedShape, type: MY_CUSTOM_SHAPE_TYPE, x: 999 }])
			expect(editor.getShape(lockedShape)!.x).toBe(xBefore)
		})

		it('should allow unlock via updateShapes without ignoreShapeLock', () => {
			editor.updateShapes([{ id: lockedShape, type: MY_CUSTOM_SHAPE_TYPE, isLocked: false }])
			expect(editor.getShape(lockedShape)!.isLocked).toBe(false)
		})
	})

	describe('locked shapes resist modification in normal mode', () => {
		it('deleteShapes should not delete locked shapes', () => {
			editor.deleteShapes([lockedShape])
			expect(editor.getShape(lockedShape)).toBeDefined()
		})

		it('duplicateShapes should not duplicate locked shapes', () => {
			const countBefore = editor.getCurrentPageShapes().length
			editor.duplicateShapes([lockedShape])
			expect(editor.getCurrentPageShapes().length).toBe(countBefore)
		})

		it('updateShapes should not move locked shapes', () => {
			const xBefore = editor.getShape(lockedShape)!.x
			editor.updateShapes([{ id: lockedShape, type: MY_CUSTOM_SHAPE_TYPE, x: 999 }])
			expect(editor.getShape(lockedShape)!.x).toBe(xBefore)
		})
	})
})
