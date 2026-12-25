@flow:STU-NILA-LANG @role:student @ui-verified
Feature: Choose NILA response language
  As a student I want to pick the language NILA answers in so that I can understand the guidance.

  Background:
    Given I am signed in as a student and I open the "NILA AI" page

  Scenario: Student chooses a language
    Then I see the "Language" options "Auto", "English", "தமிழ்" and "Tanglish"
    When I choose "தமிழ்"
    Then the chosen option is highlighted and my next question is answered in the available reviewed language

  Scenario: Student returns to automatic language
    When I choose "Auto"
    Then NILA detects the language from my question

  Scenario: Language has no reviewed content
    Given the selected language has no reviewed answer
    When I ask a question
    Then I see "Answers come only from verified AARVETHU knowledge entries. Unmatched questions go to Support."
