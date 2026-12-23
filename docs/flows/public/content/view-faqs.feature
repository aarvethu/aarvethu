@flow:PUB-PAGE-FAQS @role:public @ui-verified
Feature: Read the FAQs
  As a visitor I want to search and read frequently asked questions so that I can answer common doubts myself.

  Background:
    Given I am signed out and I open the "FAQs" page

  Scenario: Visitor browses FAQ topics
    When the page loads
    Then I see "AARVETHU FAQs."
    And I see the topic sections "Getting started", "Colleges, seats and the score", "Applying", "Fees, credits and refunds" and "Privacy and safety"
    And each question is closed until I open it

  Scenario: Visitor opens a question
    When I choose a question such as "Do I need an account to browse colleges?"
    Then the answer expands below the question
    And choosing it again closes the answer

  Scenario: Visitor searches the FAQs
    When I type a topic in the "Search accounts, fees, verification…" box
    Then only matching questions remain
    And choosing "Clear FAQ search" brings every question back
    And when nothing matches I see "No answers match" with the search text

  Scenario: No account is needed
    Given I am signed out
    When I open the FAQs page
    Then I can read every answer without signing in
