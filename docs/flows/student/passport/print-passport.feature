@flow:STU-PASSPORT-PRINT @role:student @ui-verified
Feature: Print the passport
  As a student I want to print or save my passport so that I can carry a paper copy.

  Background:
    Given I am signed in as a student and I open the "Admission Passport" page

  Scenario: Student prints the passport
    When I choose "Print passport"
    Then my browser print preview opens with the passport
    And the buttons and navigation are hidden in the printed copy

  Scenario: Student saves it as a file instead
    When I choose a PDF printer in the print preview
    Then the passport is saved as a PDF file on my device

  Scenario: Student cancels the print
    When I close the print preview
    Then I stay on the passport page and nothing is printed
