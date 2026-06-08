import {
	PageRecordType,
	TLSessionStateSnapshot,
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

	it('ignores a currentPageId that no longer exists', () => {
		const existingPageId = editor.getCurrentPageId()

		const snapshot: TLSessionStateSnapshot = {
			version: 0,
			currentPageId: PageRecordType.createId('does_not_exist'),
			pageStates: [],
		}

		loadSessionStateSnapshotIntoStore(editor.store, snapshot)

		// Should fall back to the existing page rather than using the stale reference
		expect(editor.getCurrentPageId()).toBe(existingPageId)
	})

	it('filters out selectedShapeIds that no longer exist', () => {
		const shapeA = createShapeId('a')
		const shapeB = createShapeId('b')
		editor.createShapes([
			{ id: shapeA, type: 'geo', x: 0, y: 0 },
			{ id: shapeB, type: 'geo', x: 100, y: 0 },
		])
		editor.select(shapeA, shapeB)

		// Take a snapshot with both shapes selected
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!

		// Delete shape B so the snapshot now has a stale reference
		editor.deleteShape(shapeB)

		loadSessionStateSnapshotIntoStore(editor.store, snapshot)

		// Only shape A should remain selected; the stale reference to B should be filtered
		expect(editor.getSelectedShapeIds()).toEqual([shapeA])
	})

	it('clears a focusedGroupId that no longer exists', () => {
		const groupA = createShapeId('groupA')
		editor.createShape({ id: groupA, type: 'group' })
		editor.setFocusedGroup(groupA)

		// Take a snapshot while focused on the group
		const snapshot = createSessionStateSnapshotSignal(editor.store).get()!
		expect(snapshot.pageStates![0].focusedGroupId).toBe(groupA)

		// Delete the group so the snapshot now has a stale focusedGroupId
		editor.deleteShape(groupA)

		loadSessionStateSnapshotIntoStore(editor.store, snapshot)

		// focusedGroupId should be cleared since the group no longer exists
		expect(editor.getCurrentPageState().focusedGroupId).toBe(null)
	})

	it('preserves UI flags while cleaning up stale references', () => {
		editor.updateInstanceState({
			isGridMode: true,
			isDebugMode: true,
		})

		const pageId = editor.getCurrentPageId()
		const snapshot: TLSessionStateSnapshot = {
			version: 0,
			currentPageId: PageRecordType.createId('does_not_exist'),
			isGridMode: false,
			isDebugMode: false,
			pageStates: [
				{
					pageId,
					selectedShapeIds: [createShapeId('nope')],
					focusedGroupId: createShapeId('also_nope'),
				},
			],
		}

		loadSessionStateSnapshotIntoStore(editor.store, snapshot)

		// Stale references should be cleaned up
		expect(editor.getCurrentPageId()).toBe(pageId)
		expect(editor.getSelectedShapeIds()).toEqual([])
		expect(editor.getCurrentPageState().focusedGroupId).toBe(null)

		// UI flags should be preserved (default behavior without forceOverwrite)
		expect(editor.getInstanceState()).toMatchObject({
			isGridMode: true,
			isDebugMode: true,
		})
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
