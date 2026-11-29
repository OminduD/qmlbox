import QtQuick

MediaPlayer {
    id: audioPlayer
    Component.onCompleted: {
        hasVideo = false
        hasAudio = true
    }
}
