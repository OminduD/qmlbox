import QtQuick

QtObject {
    id: playlist

    enum PlaybackMode {
        CurrentItemOnce = 0,
        CurrentItemInLoop = 1,
        Sequential = 2,
        Loop = 3,
        Random = 4
    }

    property int playbackMode: 2
    property int currentIndex: -1
    property url currentItemSource: ""
    property url playlistSource: ""
    property string playlistFormat: ""
    property var _sources: []
    readonly property int itemCount: _sources.length
    default property list<QtObject> items

    signal loaded()
    signal loadFailed()
    signal itemAdded(int start, int end)
    signal itemRemoved(int start, int end)

    function _syncCurrent() {
        if (currentIndex >= 0 && currentIndex < _sources.length)
            currentItemSource = _sources[currentIndex]
        else
            currentItemSource = ""
    }

    function addItem(source) {
        const nextList = _sources.slice()
        nextList.push(source)
        _sources = nextList
        if (currentIndex < 0) currentIndex = 0
        _syncCurrent()
        itemAdded(nextList.length - 1, nextList.length - 1)
    }

    function addItems(sources) {
        if (!sources || !sources.length) return
        const start = _sources.length
        const nextList = _sources.slice()
        for (let i = 0; i < sources.length; i++) nextList.push(sources[i])
        _sources = nextList
        if (currentIndex < 0) currentIndex = 0
        _syncCurrent()
        itemAdded(start, nextList.length - 1)
    }

    function clear() {
        const end = _sources.length - 1
        _sources = []
        currentIndex = -1
        currentItemSource = ""
        if (end >= 0) itemRemoved(0, end)
    }

    function next() {
        if (!_sources.length) return
        if (playbackMode === 4) {
            currentIndex = Math.floor(Math.random() * _sources.length)
        } else {
            currentIndex = (currentIndex + 1) % _sources.length
        }
        _syncCurrent()
    }

    function previous() {
        if (!_sources.length) return
        currentIndex = (currentIndex - 1 + _sources.length) % _sources.length
        _syncCurrent()
    }

    function shuffle() {
        if (_sources.length > 1) {
            const copy = _sources.slice()
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1))
                const tmp = copy[i]
                copy[i] = copy[j]
                copy[j] = tmp
            }
            _sources = copy
            currentIndex = 0
            _syncCurrent()
        }
    }

    function load(location, format) {
        playlistSource = location ? location.toString() : ""
        playlistFormat = format || ""
        Qt.callLater(function() { loaded() })
    }

    Component.onCompleted: {
        const initial = []
        for (let i = 0; i < items.length; i++) {
            if (items[i] && "source" in items[i]) initial.push(items[i].source)
        }
        if (initial.length) addItems(initial)
    }
}
