@flow:SUP-NILA-KB-SAVE @role:support @ui-verified
Feature: Add or update a NILA knowledge entry
  As a support user I want to add a verified answer to the knowledge base so that NILA can answer similar questions next time.

  Background:
    Given I am signed in as a support user and I open the "NILA Unanswered Queries" tab of the support console

  Scenario: Support user adds a knowledge entry
    When I fill "KB question" and the "Verified answer", and a "Category (optional)"
    And I save the entry
    Then the entry appears in the knowledge base list

  Scenario: Knowledge base is empty
    Then I see "Knowledge base is empty" with "Import the CSV or add an entry above."

  Scenario: Saving fails
    Given the entry cannot be saved
    Then I see the reason in a message
    And my text stays in the form
