import React, { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, TextInput } from "react-native"
import { Button } from "react-native-paper"
import Mainpage from '../mainpage'
import Login from '../auth/login'
import Signup from '../auth/signup'
import Dashboard from '../caretaker/dashboard'
import AddPatient from '../caretaker/addpatient'
import Patients from '../caretaker/patients'
import PatientMemories from '../caretaker/patientmemories'
import PatientMemoryTraining from '../patient/PatientMemoryTraining'
import PatientHome from '../patient/PatientHome'
import PatientIntroQuiz from '../patient/PatientIntroQuiz'
import PatientTrainingSession from '../patient/PatientTrainingSession'
import PatientQuizMode from '../patient/PatientQuizMode'
import PatientStruggleTraining from '../patient/PatientStruggleTraining'
import PatientLibraryBrowse from '../patient/PatientLibraryBrowse'
import GenericMemoryLibrary from '../caretaker/GenericMemoryLibrary'
import AdminConsole from '../auth/AdminConsole'
import CaretakerPatientQuizPool from '../caretaker/CaretakerPatientQuizPool'
import PatientMemoryFlags from '../caretaker/PatientMemoryFlags'
import ContributeMemory from '../contributor/ContributeMemory'



const App = () => {
    const stack = createNativeStackNavigator();
    return (
        <NavigationContainer >
            <stack.Navigator >
                <stack.Screen name="Mainscreen" component={Mainpage} options={{ headerShown: false }} />
                <stack.Screen name="LoginScreen" component={Login} options={{ headerShown: false }} />
                <stack.Screen name="CaretakerSignup" component={Signup} options={{ headerShown: false }} />
                <stack.Screen name="CaretakerDashboard" component={Dashboard} options={{ headerShown: false }} />
                <stack.Screen name="AddPatient" component={AddPatient} options={{ headerShown: false }} />
                <stack.Screen name="Patients" component={Patients} options={{ headerShown: false }} />
                <stack.Screen name="PatientMemories" component={PatientMemories} options={{ headerShown: false }} />
                <stack.Screen name="PatientMemoryTraining" component={PatientMemoryTraining} options={{ headerShown: false }} />
                <stack.Screen name="PatientIntroQuiz" component={PatientIntroQuiz} options={{ headerShown: false }} />
                <stack.Screen name="PatientTrainingSession" component={PatientTrainingSession} options={{ headerShown: false }} />
                <stack.Screen name="PatientQuizMode" component={PatientQuizMode} options={{ headerShown: false }} />
                <stack.Screen name="PatientStruggleTraining" component={PatientStruggleTraining} options={{ headerShown: false }} />
                <stack.Screen name="PatientHome" component={PatientHome} options={{ headerShown: false }} />
                <stack.Screen name="PatientLibraryBrowse" component={PatientLibraryBrowse} options={{ headerShown: false }} />
                <stack.Screen name="GenericMemoryLibrary" component={GenericMemoryLibrary} options={{ headerShown: false }} />
                <stack.Screen name="CaretakerPatientQuizPool" component={CaretakerPatientQuizPool} options={{ headerShown: false }} />
                <stack.Screen name="PatientMemoryFlags" component={PatientMemoryFlags} options={{ headerShown: false }} />
                <stack.Screen name="AdminConsole" component={AdminConsole} options={{ headerShown: false }} />
                <stack.Screen name="ContributeMemory" component={ContributeMemory} options={{ headerShown: false }} />
            </stack.Navigator>
        </NavigationContainer>

    )
}
export default App