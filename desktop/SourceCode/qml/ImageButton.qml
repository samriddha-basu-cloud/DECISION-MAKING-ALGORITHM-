import QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects

Rectangle{
    id: control
    signal clicked
    property alias source : image.source
    property bool hovering : false
    color: {
        if(mouseArea.pressed){
             return Qt.rgba(150/255, 150/255, 150/255, 0.7)
        }
        else{
            if(hovering) return Qt.rgba(150/255, 150/255, 150/255, 0.5)
            else return "transparent"
        }
    }

    radius: 3
    Image {
        id:  image
        smooth:  true
        mipmap: true
        antialiasing: true
        visible: true
        fillMode: Image.PreserveAspectFit
        anchors.fill: parent
        anchors.margins: padding
        sourceSize.height: height
    }

    ColorOverlay {
        anchors.fill:  image
        source:   image
        color:  mouseArea.pressed ? "white" : "black"
    }

    MouseArea{
        id:mouseArea
        anchors.fill: parent
        onClicked: control.clicked()
        hoverEnabled: true
        onEntered: hovering = true
        onExited: hovering = false;
    }
}
