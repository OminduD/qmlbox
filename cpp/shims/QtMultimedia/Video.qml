import QtQuick

VideoOutput {
    id: videoItem

    property alias source: player.source
    property alias playlist: player.playlist
    property alias autoPlay: player.autoPlay
    property alias loops: player.loops
    property alias muted: player.muted
    property alias volume: player.volume
    property alias playbackRate: player.playbackRate
    property alias playbackState: player.playbackState
    property alias mediaStatus: player.mediaStatus
    property alias status: player.status
    property alias position: player.position
    property alias duration: player.duration
    property alias hasVideo: player.hasVideo
    property alias hasAudio: player.hasAudio
    property alias error: player.error
    property alias errorString: player.errorString
    property alias bufferProgress: player.bufferProgress
    property alias seekable: player.seekable

    signal errorOccurred(int error, string errorString)
    signal paused()
    signal stopped()

    function play() { player.play() }
    function pause() { player.pause() }
    function stop() { player.stop() }
    function seek(pos) { player.setPosition(pos) }

    MediaPlayer {
        id: player
        videoOutput: videoItem
        onErrorOccurred: function(err, str) { videoItem.errorOccurred(err, str) }
        onPaused: videoItem.paused()
        onStopped: videoItem.stopped()
    }
}
