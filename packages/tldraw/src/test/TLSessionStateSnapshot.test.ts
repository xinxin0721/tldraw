import {
	TLPageId,
	TLSessionStateSnapshot,
	TLShapeId,
	createSessionStateSnapshotSignal,
	createShapeId,
	extractSessionStateFromLegacySnapshot,
	loadSessionStateSnapshotIntoStore,
	react,
} from '@tldraw/editor'
import { TestEditor } from './TestEditor'

let editor: TestEditor

beforeEach(() => {
	editor = new TestEditor()
})

describe('createSessionStateSnapshotSignal', () => {
	it('creates a signal', () => {
		const $snapshot = createSessionStateSnapshotSignal(editor.store)

		expect($snapshot.get()).toMatchObject({
			exportBackground: true,
			isDebugMode: false,
			isFocusMode: false,
			isGridMode: false,
			isToolLocked: false,
			pageStates: [
				{
					camera: {
						x: 0,
						y: 0,
						z: 1,
					},
					focusedGroupId: null,
					selectedShapeIds: [],
				},
			],
			version: 0,
		})
	})

	it('creates a signal that can be reacted to', () => {
		const $snapshot = createSessionStateSnapshotSignal(editor.store)

		let isGridMode = false
		let numPages = 0

		react('', () => {
			isGridMode = $snapshot.get()?.isGridMode ?? false
			numPages = $snapshot.get()?.pageStates?.length ?? 0
		})

		expect(isGridMode).toBe(false)
		expect(numPages).toBe(1)

		editor.updateInstanceState({ isGridMode: true })

		expect(isGridMode).toBe(true)
		expect(numPages).toBe(1)

		editor.createPage({ name: 'new page' })

		expect(isGridMode).toBe(true)
		expect(editor.getPages().length).toBe(2)
		expect(numPages).toBe(2)
	})
})

describe(loadSessionStateSnapshotIntoStore, () => {
	it('loads a snapshot into the store', () => {
		let snapshot = createSessionStateSnapshotSignal(editor.store).get()
		if (!snapshot) throw new Error('snapshot is null')

		expect(editor.getInstanceState().isGridMode).toBe(false)
		expect(editor.getCamera().x).toBe(0)
		expect(editor.getCamera().y).toBe(0)

		snapshot = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot

		snapshot.pageStates![0].camera!.x = 1
		snapshot.pageStates![0].camera!.y = 2

		loadSessionStateSnapshotIntoStore(editor.store, snapshot)

		expect(editor.getCamera().x).toBe(1)
		expect(editor.getCamera().y).toBe(2)
	})

	it('preserves existing UI flags by default', () => {
		expect(editor.getInstanceState()).toMatchObject({
			isGridMode: false,
			isFocusMode: false,
			isDebugMode: false,
			isToolLocked: false,
		})
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()
		editor.updateInstanceState({
			isGridMode: true,
			isFocusMode: true,
			isDebugMode: true,
			isToolLocked: true,
		})
		loadSessionStateSnapshotIntoStore(editor.store, snapshot!)
		expect(editor.getInstanceState()).toMatchObject({
			isGridMode: true,
			isFocusMode: true,
			isDebugMode: true,
			isToolLocked: true,
		})
	})

	it('does not crash when currentPageId is undefined', () => {
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()
		if (!snapshot) throw new Error('snapshot is null')

		const currentPageId = editor.getCurrentPageId()

		// Strip currentPageId to simulate what TlaEditor does for deep links
		const { currentPageId: _, ...snapshotWithoutPageId } = snapshot

		loadSessionStateSnapshotIntoStore(editor.store, snapshotWithoutPageId as TLSessionStateSnapshot)

		// Should preserve the existing currentPageId
		expect(editor.getCurrentPageId()).toBe(currentPageId)
	})

	it('overrides existing UI flags if you say so', () => {
		expect(editor.getInstanceState()).toMatchObject({
			isGridMode: false,
			isFocusMode: false,
			isDebugMode: false,
			isToolLocked: false,
		})
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()
		editor.updateInstanceState({
			isGridMode: true,
			isFocusMode: true,
			isDebugMode: true,
			isToolLocked: true,
		})
		loadSessionStateSnapshotIntoStore(editor.store, snapshot!, { forceOverwrite: true })
		expect(editor.getInstanceState()).toMatchObject({
			isGridMode: false,
			isFocusMode: false,
			isDebugMode: false,
			isToolLocked: false,
		})
	})

	it('falls back to existing page when currentPageId references a non-existent page', () => {
		const currentPageId = editor.getCurrentPageId()
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		const tampered = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot
		tampered.currentPageId = 'page:does_not_exist' as TLPageId

		loadSessionStateSnapshotIntoStore(editor.store, tampered)

		expect(editor.getCurrentPageId()).toBe(currentPageId)
	})

	it('filters out non-existent shapes from selectedShapeIds', () => {
		const realId = createShapeId('real')
		editor.createShape({ type: 'geo', id: realId })
		editor.select(realId)

		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		const tampered = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot
		const pageState = tampered.pageStates!.find((ps) => ps.pageId === editor.getCurrentPageId())!
		pageState.selectedShapeIds = [realId, 'shape:ghost' as TLShapeId]

		loadSessionStateSnapshotIntoStore(editor.store, tampered)

		expect(editor.getSelectedShapeIds()).toEqual([realId])
	})

	it('clears focusedGroupId when it references a non-existent shape', () => {
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		const tampered = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot
		const pageState = tampered.pageStates!.find((ps) => ps.pageId === editor.getCurrentPageId())!
		pageState.focusedGroupId = 'shape:ghost_group' as TLShapeId

		loadSessionStateSnapshotIntoStore(editor.store, tampered)

		expect(editor.getCurrentPageState().focusedGroupId).toBeNull()
	})

	it('handles multiple invalid references simultaneously', () => {
		const survivorId = createShapeId('survivor')
		editor.createShape({ type: 'geo', id: survivorId })

		const currentPageId = editor.getCurrentPageId()
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		const tampered = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot

		tampered.currentPageId = 'page:phantom' as TLPageId

		const pageState = tampered.pageStates!.find((ps) => ps.pageId === currentPageId)!
		pageState.selectedShapeIds = [
			survivorId,
			'shape:deleted_a' as TLShapeId,
			'shape:deleted_b' as TLShapeId,
		]
		pageState.focusedGroupId = 'shape:deleted_group' as TLShapeId

		loadSessionStateSnapshotIntoStore(editor.store, tampered)

		expect(editor.getCurrentPageId()).toBe(currentPageId)
		expect(editor.getSelectedShapeIds()).toEqual([survivorId])
		expect(editor.getCurrentPageState().focusedGroupId).toBeNull()
	})

	it('results in empty selection when all selectedShapeIds are invalid', () => {
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		const tampered = JSON.parse(JSON.stringify(snapshot)) as TLSessionStateSnapshot
		const pageState = tampered.pageStates!.find((ps) => ps.pageId === editor.getCurrentPageId())!
		pageState.selectedShapeIds = ['shape:nope1' as TLShapeId, 'shape:nope2' as TLShapeId]

		loadSessionStateSnapshotIntoStore(editor.store, tampered)

		expect(editor.getSelectedShapeIds()).toEqual([])
	})
})

describe(extractSessionStateFromLegacySnapshot, () => {
	it('pulls a snapshot from old data if it can', () => {
		const oldSnapshot = {
			'shape:whatever': {
				id: 'shape:whatever',
				typeName: 'shape',
			},
			'camera:whatever': {
				id: 'camera:whatever',
				typeName: 'camera',
				x: 1,
				y: 2,
				z: 3,
			},
			'page:whatever': {
				id: 'page:whatever',
				typeName: 'page',
				name: 'whatever',
				index: 'whatever',
			},
			'instance:whatever': {
				id: 'instance:whatever',
				typeName: 'instance',
				currentPageId: 'page:whatever',
			},
			'instance_page_state:whatever': {
				id: 'instance_page_state:whatever',
				typeName: 'instance_page_state',
				instanceId: 'instance:whatever',
				pageId: 'page:whatever',
				selectedShapeIds: ['shape:whatever'],
				focusedGroupId: null,
			},
		}

		expect(extractSessionStateFromLegacySnapshot(oldSnapshot as any)).toMatchInlineSnapshot(`
		{
		  "currentPageId": "page:whatever",
		  "exportBackground": false,
		  "isDebugMode": false,
		  "isFocusMode": false,
		  "isGridMode": false,
		  "isToolLocked": false,
		  "pageStates": [
		    {
		      "camera": {
		        "x": 0,
		        "y": 0,
		        "z": 1,
		      },
		      "focusedGroupId": null,
		      "pageId": "page:whatever",
		      "selectedShapeIds": [
		        "shape:whatever",
		      ],
		    },
		  ],
		  "version": 0,
		}
	`)
	})
})
