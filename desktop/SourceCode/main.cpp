#include<QApplication>
#include<QQuickStyle>
#include <QQmlApplicationEngine>
#include"topSisMethod.h"
#include"electre1Method.h"
#include "prometheemethod.h"
#include "tablemodel.h"
#include "tablelistmodel.h"
#include "clipboard.h"
#include<QQmlContext>
#include<QtWebEngineQuick>
//#include<QDate>

int main(int argc, char *argv[])
{
    QtWebEngineQuick::initialize();
#if QT_VERSION < QT_VERSION_CHECK(6, 0, 0)
    QCoreApplication::setAttribute(Qt::AA_EnableHighDpiScaling);
#endif
    qmlRegisterType<TopSisMethod>("DMA",1,0,"TopSisMethod");
    qmlRegisterType<Electre1Method>("DMA",1,0,"Electre1Method");
    qmlRegisterType<PrometheeMethod>("DMA",1,0,"PrometheeMethod");
    qmlRegisterType<TableModel>("DMA",1,0,"TableModel");
    qmlRegisterType<TableListModel>("DMA",1,0,"TableListModel");

    QApplication app(argc, argv);
    QQuickStyle::setStyle("Material");
    QQmlApplicationEngine engine;
    Clipboard  clipboard;
    engine.rootContext()->setContextProperty("clipboard",&clipboard);
    const QUrl url(QStringLiteral("qrc:/qml/main.qml"));
    QObject::connect(&engine, &QQmlApplicationEngine::objectCreated,
        &app, [url](QObject *obj, const QUrl &objUrl) {
            if (!obj && url == objUrl)
                QCoreApplication::exit(-1);
        }, Qt::QueuedConnection);
    engine.load(url);
    //if(QDate::currentDate()>QDate(2023,1,30)){ return -5;}

    int ret = app.exec();
    return ret;
}
