import QtQuick.Controls 2.5
import QtQuick 2.15
import QtCharts 2.3

Popup{
    id:popup
    padding: 0
    property alias barValues : barSeries.barValues
    property alias rankValues : barSeries.rankValues
    property var addSeries : barSeries.addSeries

    ScrollView{
        id:scrollView
        anchors.fill: parent
        padding: 0
        contentWidth:  chart.width
        contentHeight: chart.height

        ChartView
        {
            id:chart
            width:500
            height: popup.parent.height*0.95 < 500 ? 500 : popup.parent.height*0.95
            clip: true
            legend.visible: false
            legend.alignment: Qt.AlignBottom
            antialiasing: true
            property real minimumWidth: 500;
            property real barWidth : 40;

            BarSeries {
                id: barSeries
                barWidth: 0.80
                axisX: BarCategoryAxis { categories: ["Alternatives"] }
                axisY:  ValueAxis {
                    id: yAxis
                    min: 0
                    max: 1
                    tickCount: 10
                }

                property var barValues :[]
                property var rankValues:[]
                function addSeries()
                {
                    chart.width = chart.barWidth*barValues.length;
                    if(chart.width < chart.minimumWidth)chart.width = chart.minimumWidth
                    barSeries.clear();
                    for(var i=0;i<barValues.length;i++)
                    {
                        append("A"+(i+1).toString(), [barValues[i]]);
                    }
                }
            }
            theme: ChartView.ChartThemeBlueCerulean

            MouseArea
            {
                anchors.fill: parent
                hoverEnabled: true;
                onMouseXChanged: checkIsbarHovered();
                onMouseYChanged: checkIsbarHovered();
                onClicked:checkIsbarHovered();
                property int currentHoverIndex:-1;

                function checkIsbarHovered()
                {
                    var plottedWidth = mouseX - (chart.plotArea.x+ chart.plotArea.width*0.1)
                    var oneBarSetWidth = chart.plotArea.width*0.8/barSeries.count
                    if(plottedWidth>=0 && plottedWidth<= ( chart.plotArea.x + chart.plotArea.width))
                    {
                        var index  = Math.floor(plottedWidth/oneBarSetWidth);
                        var barHeight = barSeries.barValues[index];
                        var barStartY = chart.plotArea.y  +   (1-barHeight)*chart.plotArea.height;
                        var barStartX = chart.plotArea.x+chart.plotArea.width*0.1+((index)*oneBarSetWidth)
                        if(mouseY >= barStartY && mouseY <= chart.plotArea.height )
                        {
                            if(currentHoverIndex!=index)
                            {
                                currentHoverIndex=index;
                                mToolTip.x= barStartX;
                                mToolTip.y = barStartY-mToolTip.height;
                                let alternativeName = topsisMethod.dataModel.headerData(index,Qt.Vertical)
                                mToolTip.show(alternativeName+"("+(barSeries.rankValues[index]).toString()+")");
                            }
                        }
                        else currentHoverIndex=-1;
                    }
                    else currentHoverIndex=-1;
                }
            }

            ToolTip
            {
                id:mToolTip
                delay: 50
                visible: false
            }
        }
    }

    Button{
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        text:"Back"
        anchors.rightMargin: 10
        anchors.bottomMargin: 10
        onClicked: close()
    }
}
