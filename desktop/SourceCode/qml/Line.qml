import QtQuick 2.9

Rectangle{
    id: root
    property int thickNess : 1
    property bool horizontal: true
    property var follow : parent
    color: "grey"
    state: horizontal ? "horizontal" : "vertical"
    states: [
        State {
            name: "horizontal"
            PropertyChanges {
                target: root
                width: root.follow.width
                height: thickNess
            }
        },
        State {
            name: "vertical"
            PropertyChanges {
                target: root
                height:root.follow.height
                width: thickNess
            }
        }
    ]
}
